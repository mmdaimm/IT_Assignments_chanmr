import { randomBytes, randomInt } from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../db';
import { canManage } from '../lib/auth';
import { DB_ERR, HttpError, badRequest, conflict, notFound } from '../lib/http';
import { createBody, idParams, nullableDate, nullableText, text } from '../lib/schema';
import { insertRow } from '../lib/sql';
import {
  REQUEST_UPLOAD_DIR,
  SIGNED_DOC_EXT,
  SIGNED_DOC_MAX_BYTES,
  looksLikeSignedDoc,
} from '../lib/uploads';
import { assertKnownDeviceType } from './devices';

/* ========================================================================== */
/* ใบเบิก/อัพเกรดคอมพิวเตอร์และอุปกรณ์ (ตามแบบฟอร์มจริงของบริษัท)                          */
/* - พนักงานทุกแผนกส่งใบขอของตัวเองได้ (config.anyEmployee) ผู้ขอคือคนที่ log in อยู่        */
/* - แผนก IT เห็นทุกใบ แผนกอื่นเห็นเฉพาะใบของตัวเอง                                     */
/* - ขั้นตอน: ผู้ขอส่งคำขอ → IT หาอุปกรณ์และออกใบเบิก (PATCH /:id/issue)                    */
/*   → ผู้ขอพิมพ์ใบเบิกไปเซ็น → อัปโหลดใบที่เซ็น (POST /:id/signed)                         */
/*   → IT พิมพ์ใบไปเซ็นส่งมอบ แล้วอนุมัติ (PATCH /:id/review) → ไปรอที่หน้าจับคู่            */
/* - ใบเบิกแบบใหม่รวมส่วนรับมอบแล้ว ไม่มีใบรับแยก                                         */
/* - ใบที่อนุมัติก่อนมีขั้นตอนออกใบ (issued_at = NULL) ยังใช้ใบรับแบบเดิม (POST /:id/receipt)  */
/* - ยกเลิกได้เฉพาะผู้ขอเอง (POST /:id/cancel) ตอนที่ยังรออนุมัติ                            */
/* - ประเภทคำขอ: เบิก อัพเกรด ยืม คืน โอนย้าย · จำนวน/วันที่ต้องการใช้งานไม่บังคับ                */
/* - กำหนดคืนใช้กับคำขอยืมเท่านั้น (ประเภทอื่นบันทึกเป็น null)                                 */
/* ========================================================================== */

const SELECT_SQL = `
  SELECT id, request_no, employee_id, requester_name, employee_code, department, position,
         location, phone, email, request_type, device_type, quantity,
         DATE_FORMAT(needed_date, '%Y-%m-%d') AS needed_date,
         DATE_FORMAT(return_due, '%Y-%m-%d') AS return_due,
         details, programs, status,
         DATE_FORMAT(cancelled_at, '%Y-%m-%d %H:%i') AS cancelled_at,
         signed_file IS NOT NULL AS has_signed,
         DATE_FORMAT(signed_uploaded_at, '%Y-%m-%d %H:%i') AS signed_uploaded_at,
         reviewed_by_name, review_note, issued_by_name,
         DATE_FORMAT(issued_at, '%Y-%m-%d %H:%i') AS issued_at,
         DATE_FORMAT(reviewed_at, '%Y-%m-%d %H:%i') AS reviewed_at,
         receipt_device_id, receipt_device_name, receipt_brand, receipt_model, receipt_serial, receipt_code,
         receipt_spec, receipt_accessories, receipt_upgrade_items,
         receipt_file IS NOT NULL AS has_receipt,
         DATE_FORMAT(receipt_uploaded_at, '%Y-%m-%d %H:%i') AS receipt_uploaded_at,
         DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at
  FROM device_requests
`;

const REQUEST_TYPES = ['WITHDRAW', 'UPGRADE', 'BORROW', 'RETURN', 'TRANSFER'] as const;

// details/programs ยาวสุด 200 ตัว ให้พอดีช่องในเอกสาร A4 (ตรงกับ REQUEST_TEXT_MAX ของหน้าเว็บ)
const bodyProps = {
  // ตำแหน่งของผู้ขอ (ไม่บังคับ ตาราง employees ไม่มีตำแหน่ง ผู้ขอกรอกเองในใบ ว่าง = เขียนเองในเอกสาร)
  position: nullableText(100),
  // ช่อง "ประเภทคำขอ" ในใบ
  request_type: { type: 'string', enum: REQUEST_TYPES },
  // ไม่กรอก = ช่องในใบเว้นว่าง
  quantity: { type: ['integer', 'null'], minimum: 1, maximum: 999 },
  needed_date: nullableDate,
  // กำหนดคืน: เฉพาะคำขอยืม
  return_due: nullableDate,
  // ประเภทการเบิก/อัพเกรด ค่าที่ใช้ได้ตรวจกับตาราง setting_options ใน assertKnownDeviceType
  device_type: text(100),
  details: nullableText(200),
  programs: nullableText(200),
  // ช่องข้อมูลผู้ขอที่ต้องการเว้นว่างในใบ (ผู้ขอเขียนเองด้วยมือ) ค่าอื่นยังดึงจาก DB เสมอ
  blank_fields: {
    type: 'array',
    items: { type: 'string', enum: ['department', 'location', 'phone'] },
    uniqueItems: true,
    maxItems: 3,
  },
} as const;

type BlankableField = 'department' | 'location' | 'phone';

type RequestBody = {
  blank_fields?: BlankableField[];
  position?: string | null;
  request_type: (typeof REQUEST_TYPES)[number];
  device_type: string;
  quantity?: number | null;
  needed_date?: string | null;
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
  'email',
  // blank_fields เป็นตัวเลือกของฟอร์ม ไม่ใช่คอลัมน์ในตาราง
  ...Object.keys(bodyProps).filter((k) => k !== 'blank_fields'),
];

/** รายละเอียดใบรับที่ IT กรอกตอนอนุมัติ (ความยาวตรงกับคอลัมน์ใน DB และช่องในเอกสาร) */
const receiptProps = {
  receipt_device_name: nullableText(150),
  receipt_brand: nullableText(100),
  receipt_model: nullableText(100),
  receipt_serial: nullableText(100),
  receipt_code: nullableText(100),
  receipt_spec: nullableText(255),
  receipt_upgrade_items: nullableText(300),
} as const;
type ReceiptKey = keyof typeof receiptProps;
const RECEIPT_KEYS = Object.keys(receiptProps) as ReceiptKey[];

/** อุปกรณ์ที่เลือกใส่ใบรับต้องมีอยู่ สถานะใช้งานได้ และไม่ได้ถูกจับคู่กับใครอยู่ */
const assertDeviceFree = async (deviceId: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT d.status,
            EXISTS (SELECT 1 FROM device_assignments a
                    WHERE a.device_id = d.id AND a.returned_at IS NULL) AS in_use
     FROM devices d WHERE d.id = ?`,
    [deviceId],
  );
  const d = rows[0];
  if (!d) throw badRequest('ไม่พบอุปกรณ์ที่เลือก');
  if (d.status !== 'AVAILABLE') throw badRequest('อุปกรณ์ที่เลือกอยู่ระหว่างซ่อมหรือปลดระวางแล้ว');
  if (d.in_use) throw badRequest('อุปกรณ์ที่เลือกถูกจับคู่กับพนักงานอยู่ กรุณาเลือกตัวอื่น');
};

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

// ชื่อไฟล์บนดิสก์ไม่ส่งให้ client ส่งแค่ว่ามีไฟล์แล้วหรือยัง (has_signed/has_receipt) เป็น true/false
// receipt_accessories (SET ใน MySQL) ได้มาเป็น "ADAPTER,MOUSE" ส่งเป็น array
const toClient = (row: RowDataPacket): RowDataPacket =>
  ({
    ...row,
    has_signed: row.has_signed === 1,
    has_receipt: row.has_receipt === 1,
    receipt_accessories: row.receipt_accessories ? String(row.receipt_accessories).split(',') : [],
  }) as RowDataPacket;

const findRequest = async (id: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(`${SELECT_SQL} WHERE id = ?`, [id]);
  return rows[0] ? toClient(rows[0]) : undefined;
};

/** ใบของผู้ใช้คนนี้เท่านั้น (ใบของคนอื่นตอบเหมือนไม่มี ไม่บอกว่ามีอยู่จริง) */
const findOwnRequest = async (id: number, userId: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT id, request_no, employee_id, status, issued_at, signed_file, receipt_file FROM device_requests WHERE id = ?',
    [id],
  );
  const row = rows[0];
  if (!row || row.employee_id !== userId) throw notFound('ไม่พบใบขอเบิก');
  return row;
};

const signedPath = (fileName: string) => path.join(REQUEST_UPLOAD_DIR, path.basename(fileName));

type ReviewStatus = 'APPROVED' | 'REJECTED';
type ReviewBody = {
  status: ReviewStatus;
  note?: string | null;
};
const ACCESSORIES = ['ADAPTER', 'MOUSE', 'KEYBOARD', 'BAG'] as const;

type IssueBody = {
  /** อุปกรณ์ในคลังที่ IT เลือกใส่ใบเบิก (ไม่จับคู่ให้อัตโนมัติ แค่อ้างอิง) */
  receipt_device_id?: number | null;
  /** อุปกรณ์เสริมที่ส่งมอบพร้อมเครื่อง */
  receipt_accessories?: (typeof ACCESSORIES)[number][];
} & Partial<Record<ReceiptKey, string | null>>;

/**
 * ไฟล์ที่ผู้ขออัปโหลดได้ 2 ชนิด
 * - signed: ใบเบิกที่เซ็นแล้ว หลัง IT ออกใบเบิก (ใบเก่าที่อนุมัติไปก่อนแล้วอัปโหลดตามได้)
 * - receipt: ใบรับที่เซ็นแล้ว เฉพาะใบเก่าที่อนุมัติก่อนมีขั้นตอนออกใบเบิก
 */
const UPLOAD_KINDS = {
  signed: {
    file: 'signed_file',
    mime: 'signed_mime',
    at: 'signed_uploaded_at',
    statuses: ['PENDING', 'APPROVED'],
    prefix: 'req',
    suffix: 'signed',
    missing: 'ยังไม่ได้อัปโหลดใบเบิกที่เซ็นแล้ว',
    notAllowed: 'ใบนี้ไม่อนุมัติหรือถูกยกเลิกแล้ว อัปโหลดเอกสารไม่ได้',
  },
  receipt: {
    file: 'receipt_file',
    mime: 'receipt_mime',
    at: 'receipt_uploaded_at',
    statuses: ['APPROVED'],
    prefix: 'rcpt',
    suffix: 'receipt',
    missing: 'ยังไม่ได้อัปโหลดใบรับที่เซ็นแล้ว',
    notAllowed: 'อัปโหลดใบรับได้เฉพาะใบที่อนุมัติแล้วเท่านั้น',
  },
} as const;
type UploadKind = keyof typeof UPLOAD_KINDS;

/** แผนก IT เท่านั้นที่เห็นทุกใบ เปิดไฟล์ที่เซ็นของทุกคน และอนุมัติ/ไม่อนุมัติได้ */
const canReview = (user: FastifyRequest['user']) => canManage(user);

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
        body: createBody(bodyProps, ['request_type', 'device_type']),
      },
    },
    async (req, reply) => {
      const user = requireUser(req);
      const body = req.body;
      await assertKnownDeviceType(body.device_type);
      const returnDue = body.request_type === 'BORROW' ? (body.return_due ?? null) : null;
      if (returnDue && body.needed_date && returnDue < body.needed_date) {
        throw badRequest('กำหนดคืนต้องไม่ก่อนวันที่ต้องการใช้งาน');
      }

      // ข้อมูลผู้ขอ ณ วันที่ขอ (ดึงจาก DB ไม่รับจาก client)
      const [emp] = await pool.query<RowDataPacket[]>(
        'SELECT first_name, last_name, employee_code, department, location, phone, email FROM employees WHERE id = ?',
        [user.id],
      );
      const e = emp[0];
      if (!e) throw notFound('ไม่พบข้อมูลพนักงาน');

      // ช่องที่ผู้ขอเลือกเว้นว่าง = ไม่ใส่ค่าในใบ (เขียนเองบนกระดาษ)
      const blank = new Set(body.blank_fields ?? []);
      const fill = (field: BlankableField) => (blank.has(field) ? null : e[field]);
      const row = {
        ...body,
        position: body.position?.trim() || null,
        quantity: body.quantity ?? null,
        needed_date: body.needed_date ?? null,
        return_due: returnDue,
        employee_id: user.id,
        requester_name: `${e.first_name} ${e.last_name}`,
        employee_code: e.employee_code,
        department: fill('department'),
        location: fill('location'),
        phone: fill('phone'),
        email: e.email,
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

  // แผนก IT ออกใบเบิก: ใส่รายละเอียดอุปกรณ์ลงส่วนรับมอบของใบ (ยังไม่อนุมัติ) แล้วผู้ขอจึงพิมพ์ไปเซ็นได้
  // ใบเบิก: ต้องมีชื่ออุปกรณ์  ใบอัพเกรด: ต้องมีรายการอัพเกรด
  // แก้รายละเอียดซ้ำได้จนกว่าผู้ขอจะอัปโหลดใบที่เซ็นแล้ว (ใบที่เซ็นต้องตรงกับข้อมูลในระบบ)
  // ไม่ใช่ anyEmployee = เฉพาะแผนก IT (hook ใน server.ts ตอบ 403 ให้แผนกอื่น)
  app.patch<{ Params: { id: number }; Body: IssueBody }>(
    '/:id/issue',
    {
      schema: {
        params: idParams,
        body: createBody(
          {
            ...receiptProps,
            receipt_device_id: { type: ['integer', 'null'], minimum: 1 },
            receipt_accessories: {
              type: 'array',
              items: { type: 'string', enum: ACCESSORIES },
              uniqueItems: true,
              maxItems: ACCESSORIES.length,
            },
          },
          [],
        ),
      },
    },
    async (req) => {
      const { id } = req.params;
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT status, request_type, issued_at, signed_file FROM device_requests WHERE id = ?',
        [id],
      );
      const row = rows[0];
      if (!row) throw notFound('ไม่พบใบขอเบิก');
      if (row.status !== 'PENDING') throw conflict('ใบนี้ถูกดำเนินการไปแล้ว');
      if (row.issued_at && row.signed_file) {
        throw conflict('ผู้ขออัปโหลดใบที่เซ็นแล้ว แก้รายละเอียดใบเบิกไม่ได้');
      }

      // ตัดช่องว่างหัวท้าย ค่าว่าง = NULL
      const detail = Object.fromEntries(
        RECEIPT_KEYS.map((k) => [k, req.body[k]?.trim() || null]),
      ) as Record<ReceiptKey, string | null>;
      if (row.request_type === 'UPGRADE') {
        if (!detail.receipt_upgrade_items) throw badRequest('กรุณากรอกรายการอัพเกรด');
      } else if (!detail.receipt_device_name) {
        throw badRequest('กรุณากรอกชื่ออุปกรณ์');
      }
      // อุปกรณ์ที่เลือกจากคลัง (ไม่ใช่ใบอัพเกรด) ต้องยังว่างอยู่
      const deviceId = row.request_type !== 'UPGRADE' ? (req.body.receipt_device_id ?? null) : null;
      if (deviceId) await assertDeviceFree(deviceId);
      // อุปกรณ์เสริม: ใบอัพเกรดไม่มี (ไม่ได้ติ๊ก = NULL)
      const accessories =
        row.request_type !== 'UPGRADE' ? (req.body.receipt_accessories ?? []).join(',') || null : null;

      const issuer = req.user ? `${req.user.first_name} ${req.user.last_name}` : null;
      const [res] = await pool.execute<ResultSetHeader>(
        `UPDATE device_requests
         SET issued_by = ?, issued_by_name = ?, issued_at = NOW(),
             receipt_device_id = ?, receipt_accessories = ?,
             ${RECEIPT_KEYS.map((k) => `${k} = ?`).join(', ')}
         WHERE id = ? AND status = 'PENDING' AND (issued_at IS NULL OR signed_file IS NULL)`,
        [req.user?.id ?? null, issuer, deviceId, accessories, ...RECEIPT_KEYS.map((k) => detail[k]), id],
      );
      if (res.affectedRows === 0) throw conflict('ใบนี้ถูกดำเนินการไปแล้ว');
      return findRequest(id);
    },
  );

  // แผนก IT อนุมัติ (ต้องออกใบเบิกแล้ว และผู้ขออัปโหลดใบที่เซ็นแล้ว) หรือไม่อนุมัติ (ต้องระบุเหตุผล ได้ทุกเมื่อที่ยังรออนุมัติ)
  app.patch<{ Params: { id: number }; Body: ReviewBody }>(
    '/:id/review',
    {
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
        'SELECT status, issued_at, signed_file, receipt_device_id FROM device_requests WHERE id = ?',
        [id],
      );
      const row = rows[0];
      if (!row) throw notFound('ไม่พบใบขอเบิก');
      if (row.status !== 'PENDING') throw conflict('ใบนี้ถูกดำเนินการไปแล้ว');
      if (status === 'REJECTED' && !note) {
        throw badRequest('กรุณาระบุเหตุผล');
      }
      if (status === 'APPROVED') {
        if (!row.issued_at) throw badRequest('ยังไม่ได้ออกใบเบิก');
        if (!row.signed_file) throw badRequest('ผู้ขอยังไม่ได้อัปโหลดใบเบิกที่เซ็นแล้ว');
        // อุปกรณ์ที่เลือกไว้ตอนออกใบต้องยังว่างอยู่ (อาจถูกจับคู่ให้คนอื่นไประหว่างรอ)
        if (row.receipt_device_id) await assertDeviceFree(row.receipt_device_id);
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

  // ผู้ขออัปโหลดไฟล์ที่เซ็นแล้ว (PDF/JPG/PNG) อัปโหลดใหม่ได้ (แทนไฟล์เดิม) ช่วงสถานะที่อัปโหลดได้ดู UPLOAD_KINDS
  const uploadSigned = async (req: FastifyRequest<{ Params: { id: number } }>, kind: UploadKind) => {
    const k = UPLOAD_KINDS[kind];
    const user = requireUser(req);
    const { id } = req.params;
    const row = await findOwnRequest(id, user.id);
    if (!(k.statuses as readonly string[]).includes(row.status)) throw conflict(k.notAllowed);
    // ใบเบิกพิมพ์ไปเซ็นได้หลัง IT ออกใบ / ใบรับมีเฉพาะใบเก่าที่อนุมัติก่อนมีขั้นตอนออกใบ
    if (kind === 'signed' && row.status === 'PENDING' && !row.issued_at) {
      throw conflict('รอฝ่าย IT ออกใบเบิกก่อน จึงพิมพ์ไปเซ็นและอัปโหลดได้');
    }
    if (kind === 'receipt' && row.issued_at) {
      throw conflict('ใบเบิกแบบใหม่ไม่มีใบรับแยก');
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
    // toBuffer() ของ @fastify/multipart ไม่ throw เมื่อชนเพดานพอดีที่ chunk สุดท้าย
    // (ไฟล์ถูกตัดเหลือ 8 MB แล้วบันทึกเงียบ ๆ) จึงต้องเช็ค truncated ซ้ำเอง
    if (part.file.truncated) throw new HttpError(413, 'ไฟล์ใหญ่เกิน 8 MB');
    if (!looksLikeSignedDoc(part.mimetype, data)) {
      throw badRequest('ไฟล์เสียหายหรือไม่ใช่ PDF/รูปภาพจริง');
    }

    // ชื่อไฟล์สุ่ม เดาไม่ได้
    const fileName = `${k.prefix}-${id}-${randomBytes(12).toString('hex')}${ext}`;
    await fs.writeFile(signedPath(fileName), data);

    // บันทึก DB ก่อน แล้วค่อยลบไฟล์เก่า: ถ้า DB ล้มเหลวไฟล์เดิมยังอยู่ครบ
    // เงื่อนไข status ซ้ำใน UPDATE กันกรณีสถานะเปลี่ยนระหว่างอัปโหลด
    let res: ResultSetHeader;
    try {
      [res] = await pool.execute<ResultSetHeader>(
        `UPDATE device_requests SET ${k.file} = ?, ${k.mime} = ?, ${k.at} = NOW()
         WHERE id = ? AND status IN (${k.statuses.map(() => '?').join(', ')})`,
        [fileName, part.mimetype, id, ...k.statuses],
      );
    } catch (err) {
      await fs.rm(signedPath(fileName), { force: true });
      throw err;
    }
    if (res.affectedRows === 0) {
      await fs.rm(signedPath(fileName), { force: true });
      throw conflict(k.notAllowed);
    }
    const oldFile = row[k.file] as string | null;
    if (oldFile) await fs.rm(signedPath(oldFile), { force: true });
    return findRequest(id);
  };

  // เปิดไฟล์ที่เซ็นแล้ว: ผู้ขอ หรือแผนก IT เท่านั้น
  const sendSigned = async (
    req: FastifyRequest<{ Params: { id: number } }>,
    reply: FastifyReply,
    kind: UploadKind,
  ) => {
    const k = UPLOAD_KINDS[kind];
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT request_no, employee_id, ${k.file} AS file, ${k.mime} AS mime FROM device_requests WHERE id = ?`,
      [req.params.id],
    );
    const row = rows[0];
    if (!row || (!canReview(req.user) && row.employee_id !== req.user?.id)) {
      throw notFound('ไม่พบใบขอเบิก');
    }
    if (!row.file) throw notFound(k.missing);

    const file = signedPath(row.file);
    try {
      await fs.access(file);
    } catch {
      throw notFound('ไม่พบไฟล์เอกสาร');
    }
    const ext = path.extname(row.file);
    return reply
      .type(row.mime)
      .header('Content-Disposition', `inline; filename="${row.request_no}-${k.suffix}${ext}"`)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Cache-Control', 'private, no-store')
      .send(createReadStream(file));
  };

  const fileRoute = { schema: { params: idParams } };
  const uploadRoute = { config: { anyEmployee: true }, schema: { params: idParams } };

  // ใบเบิกที่เซ็นแล้ว
  app.post<{ Params: { id: number } }>('/:id/signed', uploadRoute, (req) => uploadSigned(req, 'signed'));
  app.get<{ Params: { id: number } }>('/:id/signed', fileRoute, (req, reply) => sendSigned(req, reply, 'signed'));
  // ใบรับที่เซ็นแล้ว (หลังอนุมัติ)
  app.post<{ Params: { id: number } }>('/:id/receipt', uploadRoute, (req) => uploadSigned(req, 'receipt'));
  app.get<{ Params: { id: number } }>('/:id/receipt', fileRoute, (req, reply) => sendSigned(req, reply, 'receipt'));
};

export default requestsRoutes;
