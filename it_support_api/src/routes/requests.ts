import { randomBytes, randomInt } from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../db';
import { canManage } from '../lib/auth';
import { DB_ERR, HttpError, badRequest, conflict, notFound } from '../lib/http';
import { createBody, date, idParams, nullableDate, nullableText, text } from '../lib/schema';
import { insertRow } from '../lib/sql';
import {
  REQUEST_UPLOAD_DIR,
  SIGNED_DOC_EXT,
  SIGNED_DOC_MAX_BYTES,
  looksLikeSignedDoc,
} from '../lib/uploads';
import { assertKnownDeviceType } from './devices';

/* ========================================================================== */
/* ใบคำขอเบิก/ยืม/คืน/โอนย้ายอุปกรณ์                                              */
/* - พนักงานทุกแผนกส่งใบขอของตัวเองได้ (config.anyEmployee) ผู้ขอคือคนที่ log in อยู่ */
/* - แผนก IT เห็นทุกใบ แผนกอื่นเห็นเฉพาะใบของตัวเอง                                */
/* - ขั้นตอน: ส่งใบ → พิมพ์ไปเซ็น → ผู้ขออัปโหลดใบที่เซ็นแล้ว → IT ตรวจและนำไปขอเบิก     */
/* - IT อนุมัติ/ไม่อนุมัติได้ที่ PATCH /:id/review อนุมัติได้ทันทีไม่ต้องรอเอกสารครบ        */
/* - สถานะเอกสาร (หน้าเว็บคำนวณเอง): ยกเลิก = ยกเลิกการขอ, มีใบที่เซ็น = ครบถ้วน, อื่น ๆ = รอเอกสาร */
/* - ยกเลิกได้เฉพาะผู้ขอเอง (POST /:id/cancel) ตอนที่ยังรออนุมัติ                         */
/* ========================================================================== */

const SELECT_SQL = `
  SELECT id, request_no, employee_id, requester_name, employee_code, department,
         location, phone, request_type, device_type, quantity,
         DATE_FORMAT(needed_date, '%Y-%m-%d') AS needed_date,
         DATE_FORMAT(return_due, '%Y-%m-%d') AS return_due,
         details, programs, status,
         DATE_FORMAT(cancelled_at, '%Y-%m-%d %H:%i') AS cancelled_at,
         signed_file IS NOT NULL AS has_signed,
         DATE_FORMAT(signed_uploaded_at, '%Y-%m-%d %H:%i') AS signed_uploaded_at,
         reviewed_by_name, review_note,
         DATE_FORMAT(reviewed_at, '%Y-%m-%d %H:%i') AS reviewed_at,
         DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at
  FROM device_requests
`;

// details/programs ยาวสุด 200 ตัว ให้พอดีช่องในเอกสาร A4 (ตรงกับ REQUEST_TEXT_MAX ของหน้าเว็บ)
const bodyProps = {
  request_type: { type: 'string', enum: ['WITHDRAW', 'BORROW', 'RETURN', 'TRANSFER'] },
  // ค่าที่ใช้ได้ตรวจกับตาราง setting_options ใน assertKnownDeviceType
  device_type: text(100),
  quantity: { type: 'integer', minimum: 1, maximum: 999 },
  needed_date: date,
  return_due: nullableDate,
  details: nullableText(200),
  programs: nullableText(200),
} as const;

type RequestBody = {
  request_type: 'WITHDRAW' | 'BORROW' | 'RETURN' | 'TRANSFER';
  device_type: string;
  quantity: number;
  needed_date: string;
  return_due?: string | null;
  details?: string | null;
  programs?: string | null;
};

const COLUMNS = [
  'request_no',
  'employee_id',
  'requester_name',
  'employee_code',
  'department',
  'location',
  'phone',
  ...Object.keys(bodyProps),
];

const requireUser = (req: FastifyRequest) => {
  if (!req.user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบก่อนส่งใบขอเบิก');
  return req.user;
};

// REQ-YYYYMMDD-XXXXXX (ไม่ใช้ตัวที่สับสนง่าย เช่น 0/O, 1/I)
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newRequestNo = () => {
  // วันที่ตามเวลาไทย (container อาจตั้งเป็น UTC)
  const ymd = new Date()
    .toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
    .replaceAll('-', '');
  const code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
  return `REQ-${ymd}-${code}`;
};

// ชื่อไฟล์บนดิสก์ไม่ส่งให้ client ส่งแค่ว่ามีไฟล์แล้วหรือยัง (has_signed) เป็น true/false
const toClient = (row: RowDataPacket): RowDataPacket => ({ ...row, has_signed: row.has_signed === 1 }) as RowDataPacket;

const findRequest = async (id: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(`${SELECT_SQL} WHERE id = ?`, [id]);
  return rows[0] ? toClient(rows[0]) : undefined;
};

/** ใบของผู้ใช้คนนี้เท่านั้น (ใบของคนอื่นตอบเหมือนไม่มี ไม่บอกว่ามีอยู่จริง) */
const findOwnRequest = async (id: number, userId: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT id, request_no, employee_id, status, signed_file FROM device_requests WHERE id = ?',
    [id],
  );
  const row = rows[0];
  if (!row || row.employee_id !== userId) throw notFound('ไม่พบใบขอเบิก');
  return row;
};

const signedPath = (fileName: string) => path.join(REQUEST_UPLOAD_DIR, path.basename(fileName));

type ReviewStatus = 'APPROVED' | 'REJECTED';

/** สถานะที่ผู้ขอยังอัปโหลดใบที่เซ็นได้ (IT อนุมัติก่อนเอกสารครบได้ จึงอัปโหลดตามทีหลังได้) */
const UPLOADABLE = ['PENDING', 'APPROVED'];

/**
 * ชั่วคราว: เปิดหน้าจัดการใบเบิกให้ทุกแผนก (เห็นทุกใบ เปิดใบที่เซ็นของทุกคน อนุมัติ/ไม่อนุมัติ/ยกเลิกได้)
 * ตั้งเป็น false เพื่อกลับไปเป็นเฉพาะแผนก IT (ต้องแก้ REVIEW_OPEN_TO_ALL ของหน้าเว็บให้ตรงกันด้วย)
 */
const REVIEW_OPEN_TO_ALL = true;
const canReview = (user: FastifyRequest['user']) => REVIEW_OPEN_TO_ALL || canManage(user);

const isDuplicate = (err: unknown) =>
  (err as { code?: unknown } | null)?.code === DB_ERR.DUPLICATE;

const requestsRoutes: FastifyPluginAsync = async (app) => {
  // IT เห็นทุกใบ แผนกอื่นเห็นเฉพาะของตัวเอง (ใหม่สุดก่อน)
  app.get('/', async (req) => {
    if (canReview(req.user)) {
      const [rows] = await pool.query<RowDataPacket[]>(`${SELECT_SQL} ORDER BY id DESC`);
      return rows.map(toClient);
    }
    const user = requireUser(req);
    const [rows] = await pool.query<RowDataPacket[]>(
      `${SELECT_SQL} WHERE employee_id = ? ORDER BY id DESC`,
      [user.id],
    );
    return rows.map(toClient);
  });

  app.get<{ Params: { id: number } }>(
    '/:id',
    { schema: { params: idParams } },
    async (req) => {
      const row = await findRequest(req.params.id);
      // ใบของคนอื่นตอบเหมือนไม่มี ไม่บอกว่ามีอยู่จริง
      if (!row || (!canReview(req.user) && row.employee_id !== req.user?.id)) {
        throw notFound('ไม่พบใบขอเบิก');
      }
      return row;
    },
  );

  app.post<{ Body: RequestBody }>(
    '/',
    {
      config: { anyEmployee: true },
      schema: {
        body: createBody(bodyProps, ['request_type', 'device_type', 'quantity', 'needed_date']),
      },
    },
    async (req, reply) => {
      const user = requireUser(req);
      const body = req.body;
      await assertKnownDeviceType(body.device_type);

      // กำหนดคืนใช้กับคำขอยืมเท่านั้น
      const returnDue = body.request_type === 'BORROW' ? (body.return_due ?? null) : null;
      if (body.request_type === 'BORROW' && !returnDue) {
        throw badRequest('คำขอยืมต้องระบุกำหนดคืน');
      }
      if (returnDue && returnDue < body.needed_date) {
        throw badRequest('กำหนดคืนต้องไม่ก่อนวันที่ต้องการใช้งาน');
      }

      // ข้อมูลผู้ขอ ณ วันที่ขอ (ดึงจาก DB ไม่รับจาก client)
      const [emp] = await pool.query<RowDataPacket[]>(
        'SELECT first_name, last_name, employee_code, department, location, phone FROM employees WHERE id = ?',
        [user.id],
      );
      const e = emp[0];
      if (!e) throw notFound('ไม่พบข้อมูลพนักงาน');

      const row = {
        ...body,
        return_due: returnDue,
        employee_id: user.id,
        requester_name: `${e.first_name} ${e.last_name}`,
        employee_code: e.employee_code,
        department: e.department,
        location: e.location,
        phone: e.phone,
      };

      // เลขที่เอกสารสุ่ม ชนกันได้ยากมาก ถ้าชนก็สุ่มใหม่
      for (let attempt = 0; ; attempt++) {
        try {
          const id = await insertRow('device_requests', { ...row, request_no: newRequestNo() }, COLUMNS);
          return reply.code(201).send(await findRequest(id));
        } catch (err) {
          if (!isDuplicate(err) || attempt >= 4) throw err;
        }
      }
    },
  );

  // ผู้ขอยกเลิกใบของตัวเอง (เฉพาะใบที่ยังรออนุมัติ) ใบยังเก็บไว้ แค่เปลี่ยนสถานะเป็น CANCELLED
  app.post<{ Params: { id: number } }>(
    '/:id/cancel',
    { config: { anyEmployee: true }, schema: { params: idParams } },
    async (req) => {
      const user = requireUser(req);
      const { id } = req.params;
      const row = await findOwnRequest(id, user.id);
      if (row.status !== 'PENDING') {
        throw conflict('ยกเลิกได้เฉพาะใบที่ยังรออนุมัติเท่านั้น');
      }
      // เงื่อนไข status ซ้ำใน UPDATE กันกรณี IT อนุมัติพร้อมกันพอดี
      const [res] = await pool.execute<ResultSetHeader>(
        `UPDATE device_requests SET status = 'CANCELLED', cancelled_at = NOW()
         WHERE id = ? AND status = 'PENDING'`,
        [id],
      );
      if (res.affectedRows === 0) throw conflict('ยกเลิกได้เฉพาะใบที่ยังรออนุมัติเท่านั้น');
      return findRequest(id);
    },
  );

  // แผนก IT ตรวจใบ: อนุมัติ (ไม่ต้องรอเอกสารครบ) หรือไม่อนุมัติ (ต้องระบุเหตุผล)
  // ไม่ใช่ anyEmployee = เฉพาะแผนก IT (ตรวจใน server.ts) ตอนนี้เปิดให้ทุกแผนกชั่วคราวด้วย REVIEW_OPEN_TO_ALL
  app.patch<{ Params: { id: number }; Body: { status: ReviewStatus; note?: string | null } }>(
    '/:id/review',
    {
      config: { anyEmployee: REVIEW_OPEN_TO_ALL },
      schema: {
        params: idParams,
        body: createBody(
          {
            status: { type: 'string', enum: ['APPROVED', 'REJECTED'] },
            note: nullableText(255),
          },
          ['status'],
        ),
      },
    },
    async (req) => {
      const { id } = req.params;
      const { status } = req.body;
      const note = req.body.note?.trim() || null;
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT status FROM device_requests WHERE id = ?',
        [id],
      );
      const row = rows[0];
      if (!row) throw notFound('ไม่พบใบขอเบิก');
      if (row.status !== 'PENDING') throw conflict('ใบนี้ถูกดำเนินการไปแล้ว');
      if (status === 'REJECTED' && !note) {
        throw badRequest('กรุณาระบุเหตุผล');
      }

      const reviewer = req.user ? `${req.user.first_name} ${req.user.last_name}` : null;
      // เงื่อนไข status ซ้ำใน UPDATE กันกรณีผู้ขอยกเลิก/IT อีกคนดำเนินการพร้อมกัน
      const [res] = await pool.execute<ResultSetHeader>(
        `UPDATE device_requests
         SET status = ?, review_note = ?, reviewed_by = ?, reviewed_by_name = ?, reviewed_at = NOW()
         WHERE id = ? AND status = 'PENDING'`,
        [status, note, req.user?.id ?? null, reviewer, id],
      );
      if (res.affectedRows === 0) throw conflict('ใบนี้ถูกดำเนินการไปแล้ว');
      return findRequest(id);
    },
  );

  // ผู้ขออัปโหลดใบที่เซ็นแล้ว (PDF/JPG/PNG) ส่งให้ IT อัปโหลดใหม่ได้ (แทนไฟล์เดิม)
  // ทั้งตอนรออนุมัติและหลังอนุมัติ (IT อนุมัติก่อนเอกสารครบได้) แต่ไม่ได้ถ้าไม่อนุมัติ/ยกเลิกแล้ว
  app.post<{ Params: { id: number } }>(
    '/:id/signed',
    { config: { anyEmployee: true }, schema: { params: idParams } },
    async (req) => {
      const user = requireUser(req);
      const { id } = req.params;
      const row = await findOwnRequest(id, user.id);
      if (!UPLOADABLE.includes(row.status)) {
        throw conflict('ใบนี้ไม่อนุมัติหรือถูกยกเลิกแล้ว อัปโหลดเอกสารไม่ได้');
      }

      const part = await req.file({ limits: { fileSize: SIGNED_DOC_MAX_BYTES, files: 1 } });
      if (!part) throw badRequest('กรุณาเลือกไฟล์เอกสารที่เซ็นแล้ว');
      const ext = SIGNED_DOC_EXT[part.mimetype];
      if (!ext) {
        part.file.resume(); // ระบาย stream ทิ้งเพื่อไม่ให้ request ค้าง
        throw badRequest('รองรับเฉพาะไฟล์ PDF, JPG และ PNG เท่านั้น');
      }
      let data: Buffer;
      try {
        data = await part.toBuffer();
      } catch (err) {
        if ((err as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
          throw new HttpError(413, 'ไฟล์ใหญ่เกิน 8 MB');
        }
        throw err;
      }
      if (!looksLikeSignedDoc(part.mimetype, data)) {
        throw badRequest('ไฟล์เสียหายหรือไม่ใช่ PDF/รูปภาพจริง');
      }

      // ชื่อไฟล์สุ่ม เดาไม่ได้
      const fileName = `req-${id}-${randomBytes(12).toString('hex')}${ext}`;
      await fs.writeFile(signedPath(fileName), data);

      // บันทึก DB ก่อน แล้วค่อยลบไฟล์เก่า: ถ้า DB ล้มเหลวไฟล์เดิมยังอยู่ครบ
      // เงื่อนไข status ซ้ำใน UPDATE กันกรณีถูกยกเลิก/อนุมัติระหว่างอัปโหลด
      let res: ResultSetHeader;
      try {
        [res] = await pool.execute<ResultSetHeader>(
          `UPDATE device_requests
           SET signed_file = ?, signed_mime = ?, signed_uploaded_at = NOW()
           WHERE id = ? AND status IN ('PENDING', 'APPROVED')`,
          [fileName, part.mimetype, id],
        );
      } catch (err) {
        await fs.rm(signedPath(fileName), { force: true });
        throw err;
      }
      if (res.affectedRows === 0) {
        await fs.rm(signedPath(fileName), { force: true });
        throw conflict('ใบนี้ไม่อนุมัติหรือถูกยกเลิกแล้ว อัปโหลดเอกสารไม่ได้');
      }
      if (row.signed_file) await fs.rm(signedPath(row.signed_file), { force: true });
      return findRequest(id);
    },
  );

  // เปิดใบที่เซ็นแล้ว: ผู้ขอ หรือแผนก IT เท่านั้น
  app.get<{ Params: { id: number } }>(
    '/:id/signed',
    { schema: { params: idParams } },
    async (req, reply) => {
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT request_no, employee_id, signed_file, signed_mime FROM device_requests WHERE id = ?',
        [req.params.id],
      );
      const row = rows[0];
      if (!row || (!canReview(req.user) && row.employee_id !== req.user?.id)) {
        throw notFound('ไม่พบใบขอเบิก');
      }
      if (!row.signed_file) throw notFound('ยังไม่ได้อัปโหลดเอกสารที่เซ็นแล้ว');

      const file = signedPath(row.signed_file);
      try {
        await fs.access(file);
      } catch {
        throw notFound('ไม่พบไฟล์เอกสาร');
      }
      const ext = path.extname(row.signed_file);
      return reply
        .type(row.signed_mime)
        .header('Content-Disposition', `inline; filename="${row.request_no}-signed${ext}"`)
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .send(createReadStream(file));
    },
  );
};

export default requestsRoutes;
