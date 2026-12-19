import type { FastifyPluginAsync } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../db';
import { DB_ERR, badRequest, notFound, rethrowDbError } from '../lib/http';
import {
  createBody,
  date,
  idParams,
  nullableDate,
  nullableText,
  patchBody,
} from '../lib/schema';
import { insertRow, updateRow } from '../lib/sql';

const SELECT_SQL = `
  SELECT
    da.id,
    da.device_id,
    da.employee_id,
    DATE_FORMAT(da.assigned_at, '%Y-%m-%d') AS assigned_at,
    DATE_FORMAT(da.returned_at, '%Y-%m-%d') AS returned_at,
    da.note,
    da.request_id,
    DATE_FORMAT(da.due_date, '%Y-%m-%d') AS due_date,
    r.request_no,
    r.request_type,
    d.device_name,
    d.device_type,
    d.brand,
    d.model,
    d.serial_number,
    d.teamview_id,
    e.employee_code,
    e.first_name,
    e.last_name,
    e.department
  FROM device_assignments da
  JOIN devices d ON d.id = da.device_id
  JOIN employees e ON e.id = da.employee_id
  LEFT JOIN device_requests r ON r.id = da.request_id
`;

// ใช้เป็น schema ตรวจ input และเป็น whitelist ชื่อคอลัมน์ที่อนุญาตให้บันทึก
const bodyProps = {
  device_id: idParams.properties.id,
  employee_id: idParams.properties.id,
  assigned_at: date,
  returned_at: nullableDate,
  note: nullableText(255),
} as const;

// แก้ไขได้เฉพาะช่องเหล่านี้ (request_id/due_date ตั้งตอนสร้างจากใบขอเท่านั้น)
const COLUMNS = Object.keys(bodyProps);
// ตอนสร้าง: + ใบขอที่มา และกำหนดคืน (ระบบตั้งจากใบยืม ไม่รับจาก client)
const INSERT_COLUMNS = [...COLUMNS, 'request_id', 'due_date'];

type AssignmentBody = {
  device_id?: number;
  employee_id?: number;
  assigned_at?: string;
  returned_at?: string | null;
  note?: string | null;
  /** จับคู่จากใบขอเบิก/ยืมที่อนุมัติแล้ว (ใบยืม = ตั้งกำหนดคืนให้) */
  request_id?: number | null;
};

const DB_MESSAGES = {
  [DB_ERR.DUPLICATE]: 'อุปกรณ์นี้ถูกเบิกใช้งานอยู่แล้ว',
  [DB_ERR.MISSING_REF]: 'ไม่พบอุปกรณ์หรือพนักงานที่เลือก',
};

const DEVICE_BLOCKED_MSG: Record<string, string> = {
  REPAIR: 'อุปกรณ์นี้อยู่ระหว่างส่งซ่อม ไม่สามารถเบิกได้',
  RETIRED: 'อุปกรณ์นี้ถูกปลดระวางแล้ว ไม่สามารถเบิกได้',
};

const findAssignment = async (id: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(`${SELECT_SQL} WHERE da.id = ?`, [id]);
  return rows[0];
};

// ตรวจซ้ำฝั่ง API โดยไม่พึ่งการกรองของหน้าเว็บ
// (หน้าอาจเปิดค้างไว้กับข้อมูลเก่า หรือมีการเรียก API ตรง) ตรวจเฉพาะค่าที่ส่งมา
const assertAssignable = async (deviceId?: number, employeeId?: number) => {
  if (deviceId !== undefined) {
    const [rows] = await pool.query<RowDataPacket[]>('SELECT status FROM devices WHERE id = ?', [
      deviceId,
    ]);
    if (rows.length === 0) throw badRequest('ไม่พบอุปกรณ์ที่เลือก');
    const msg = DEVICE_BLOCKED_MSG[rows[0].status];
    if (msg) throw badRequest(msg);
  }
  if (employeeId !== undefined) {
    const [rows] = await pool.query<RowDataPacket[]>('SELECT status FROM employees WHERE id = ?', [
      employeeId,
    ]);
    if (rows.length === 0) throw badRequest('ไม่พบพนักงานที่เลือก');
    if (rows[0].status !== 'ACTIVE') {
      throw badRequest('พนักงานคนนี้ลาออกแล้ว ไม่สามารถเบิกอุปกรณ์ได้');
    }
  }
};

// อุปกรณ์ที่ IT เลือกไว้ตอนอนุมัติใบเบิกของพนักงานคนนี้ จะจับคู่ได้เมื่อเอกสารครบแล้ว
// (ผู้ขออัปโหลดทั้งใบเบิกและใบรับที่เซ็นแล้ว)
const assertRequestDocsComplete = async (deviceId: number, employeeId: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    // ใบเบิกแบบใหม่ (issued_at) ต้องมีแค่ใบเบิกที่เซ็น ใบเก่าต้องมีใบรับที่เซ็นด้วย
    `SELECT request_no, signed_file IS NOT NULL AS has_signed,
            (issued_at IS NOT NULL OR receipt_file IS NOT NULL) AS has_receipt
       FROM device_requests
      WHERE status = 'APPROVED' AND receipt_device_id = ? AND employee_id = ?
        AND (signed_file IS NULL OR (issued_at IS NULL AND receipt_file IS NULL))
      LIMIT 1`,
    [deviceId, employeeId],
  );
  if (rows.length === 0) return;
  const missing = [!rows[0].has_signed && 'ใบเบิก', !rows[0].has_receipt && 'ใบรับ']
    .filter(Boolean)
    .join('และ');
  throw badRequest(
    `ใบเบิก ${rows[0].request_no} เอกสารยังไม่ครบ (ยังไม่ได้อัปโหลด${missing}ที่เซ็นแล้ว) จึงยังจับคู่ไม่ได้`,
  );
};

/**
 * ใบขอที่อ้างถึงต้องอนุมัติแล้ว เป็นของพนักงานคนนี้ และ IT เลือกอุปกรณ์ชิ้นนี้ไว้ตอนออกใบ
 * คืนกำหนดคืน (ใบยืม) ไว้ใส่ในการจับคู่
 */
const requestDueDate = async (requestId: number, deviceId: number, employeeId: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT request_type, DATE_FORMAT(return_due, '%Y-%m-%d') AS return_due
       FROM device_requests
      WHERE id = ? AND status = 'APPROVED' AND receipt_device_id = ? AND employee_id = ?`,
    [requestId, deviceId, employeeId],
  );
  if (!rows[0]) throw badRequest('ใบขอที่อ้างถึงไม่ตรงกับอุปกรณ์/พนักงาน หรือยังไม่อนุมัติ');
  return rows[0].request_type === 'BORROW' ? (rows[0].return_due as string | null) : null;
};

// วันที่คืนต้องไม่ก่อนวันที่เบิก (รูปแบบ YYYY-MM-DD เทียบแบบข้อความได้)
const assertDates = (assignedAt?: string | null, returnedAt?: string | null) => {
  if (assignedAt && returnedAt && returnedAt < assignedAt) {
    throw badRequest('วันที่คืนต้องไม่ก่อนวันที่เบิก');
  }
};

const assignmentsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async () => {
    const [rows] = await pool.query<RowDataPacket[]>(
      `${SELECT_SQL} ORDER BY da.returned_at IS NOT NULL, da.assigned_at DESC, da.id DESC`,
    );
    return rows;
  });

  app.post<{ Body: AssignmentBody }>(
    '/',
    {
      schema: {
        body: createBody(
          { ...bodyProps, request_id: { type: ['integer', 'null'], minimum: 1 } },
          ['device_id', 'employee_id', 'assigned_at'],
        ),
      },
    },
    async (req, reply) => {
      const { device_id: deviceId, employee_id: employeeId } = req.body as Required<AssignmentBody>;
      await assertAssignable(deviceId, employeeId);
      await assertRequestDocsComplete(deviceId, employeeId);
      assertDates(req.body.assigned_at, req.body.returned_at);
      const requestId = req.body.request_id ?? null;
      const dueDate = requestId ? await requestDueDate(requestId, deviceId, employeeId) : null;
      const row = { ...req.body, request_id: requestId, due_date: dueDate };
      const id = await insertRow('device_assignments', row, INSERT_COLUMNS).catch((err) =>
        rethrowDbError(err, DB_MESSAGES),
      );
      return reply.code(201).send(await findAssignment(id));
    },
  );

  app.patch<{ Params: { id: number }; Body: AssignmentBody }>(
    '/:id',
    { schema: { params: idParams, body: patchBody(bodyProps) } },
    async (req) => {
      const current = await findAssignment(req.params.id);
      if (!current) throw notFound('ไม่พบรายการเบิก-จ่าย');
      // ตรวจเฉพาะตอนเปลี่ยนอุปกรณ์หรือพนักงาน ส่วนการบันทึกคืน (returned_at) ต้องทำได้เสมอ
      // แม้พนักงานจะลาออกหรืออุปกรณ์ส่งซ่อมไปแล้ว
      await assertAssignable(req.body.device_id, req.body.employee_id);
      assertDates(
        req.body.assigned_at ?? current.assigned_at,
        req.body.returned_at === undefined ? current.returned_at : req.body.returned_at,
      );
      await updateRow('device_assignments', req.params.id, req.body, COLUMNS).catch((err) =>
        rethrowDbError(err, DB_MESSAGES),
      );
      return findAssignment(req.params.id);
    },
  );
};

export default assignmentsRoutes;
