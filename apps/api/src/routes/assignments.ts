import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../db';
import type { PoolConnection } from 'mysql2/promise';
import { dayThai, todayThai } from '../lib/date';
import { decryptRow } from '../lib/crypto';
import { hideDeviceInternal } from '../lib/device-privacy';
import { DB_ERR, badRequest, conflict, notFound, rethrowDbError } from '../lib/http';
import {
  ID_MAX,
  createBody,
  date,
  idParams,
  nullableDate,
  nullableText,
  patchBody,
  text,
} from '../lib/schema';
import { docName } from '../lib/request-doc';
import { REQUEST_DEVICE_SQL, devicePairedSql } from '../lib/request-sql';
import { insertRow, updateRow, withTransaction } from '../lib/sql';
import { requireReason } from '../lib/text';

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
    d.asset_code,
    d.device_name,
    d.device_type,
    d.brand,
    d.model,
    d.serial_number,
    d.teamview_id,
    e.employee_code,
    e.first_name,
    e.last_name,
    e.department,
    e.status AS employee_status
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

// แก้ไขได้เฉพาะช่องเหล่านี้ (request_id ตั้งตอนสร้างจากใบขอเท่านั้น due_date แก้ผ่าน PATCH /:id/due-date)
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
  /** กำหนดคืนที่ IT แก้ตอนจับคู่ (เฉพาะใบยืม ไม่ส่ง = ใช้กำหนดคืนตามใบ) */
  due_date?: string | null;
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
  return rows[0] && decryptRow('devices', rows[0]);
};

// ตรวจซ้ำฝั่ง API โดยไม่พึ่งการกรองของหน้าเว็บ
// (หน้าอาจเปิดค้างไว้กับข้อมูลเก่า หรือมีการเรียก API ตรง) ตรวจเฉพาะค่าที่ส่งมา
// ล็อกแถวอุปกรณ์/พนักงานไว้ กันปลดระวาง ลาออก หรืออนุมัติใบอื่นพร้อมกับจับคู่ (ล็อกอุปกรณ์ก่อนเสมอ กัน deadlock)
const assertAssignable = async (conn: PoolConnection, deviceId?: number, employeeId?: number) => {
  if (deviceId !== undefined) {
    const [rows] = await conn.query<RowDataPacket[]>(
      'SELECT status FROM devices WHERE id = ? FOR UPDATE',
      [deviceId],
    );
    if (rows.length === 0) throw badRequest('ไม่พบอุปกรณ์ที่เลือก');
    const msg = DEVICE_BLOCKED_MSG[rows[0].status];
    if (msg) throw badRequest(msg);
  }
  if (employeeId !== undefined) {
    const [rows] = await conn.query<RowDataPacket[]>(
      'SELECT status FROM employees WHERE id = ? FOR UPDATE',
      [employeeId],
    );
    if (rows.length === 0) throw badRequest('ไม่พบพนักงานที่เลือก');
    if (rows[0].status !== 'ACTIVE') {
      throw badRequest('พนักงานคนนี้ลาออกแล้ว ไม่สามารถเบิกอุปกรณ์ได้');
    }
  }
};

// อุปกรณ์ที่ IT เลือกไว้ตอนอนุมัติใบเบิกของพนักงานคนนี้ จะจับคู่ได้เมื่อเอกสารครบแล้ว
// (ผู้ขออัปโหลดทั้งใบเบิกและใบรับที่เซ็นแล้ว) หรือ IT ปิดใบเก่าโดยยกเว้นเอกสารแล้ว (docs_waived_at)
const assertRequestDocsComplete = async (
  conn: PoolConnection,
  deviceId: number,
  employeeId: number,
) => {
  const [rows] = await conn.query<RowDataPacket[]>(
    // ใบเบิกแบบใหม่ (issued_at) ต้องมีแค่ใบเบิกที่เซ็น ใบเก่าต้องมีใบรับที่เซ็นด้วย
    `SELECT request_no, request_type, signed_file IS NOT NULL AS has_signed,
            (issued_at IS NOT NULL OR receipt_file IS NOT NULL) AS has_receipt
       FROM ${REQUEST_DEVICE_SQL} x JOIN device_requests ON device_requests.id = x.request_id
      WHERE status = 'APPROVED' AND employee_id = ?
        AND (signed_file IS NULL OR (issued_at IS NULL AND receipt_file IS NULL))
        AND docs_waived_at IS NULL
      LIMIT 1`,
    [deviceId, deviceId, employeeId],
  );
  if (rows.length === 0) return;
  const doc = docName(rows[0].request_type);
  const missing = [!rows[0].has_signed && doc, !rows[0].has_receipt && 'ใบรับ']
    .filter(Boolean)
    .join('และ');
  throw badRequest(
    `${doc} ${rows[0].request_no} เอกสารยังไม่ครบ (ยังไม่ได้อัปโหลด${missing}ที่เซ็นแล้ว) จึงยังจับคู่ไม่ได้ ถ้าไม่มีเอกสารแล้ว ให้กดปิดใบเก่าที่หน้าจัดการใบขออุปกรณ์`,
  );
};

/**
 * จับคู่โดยไม่อ้างใบ (เช่น IT เพิ่มเครื่องเองที่หน้าจับคู่): หาใบเบิก/ยืมที่อนุมัติแล้ว
 * ที่ IT เลือกเครื่องนี้ให้พนักงานคนนี้และยังไม่เคยจับคู่ แล้วผูกให้เอง กำหนดคืนของใบยืมจะได้ไม่หาย
 * ยังไม่เคยจับคู่ = ไม่มีการจับคู่เครื่องนี้ที่อ้างใบนี้ และ (ใบก่อนมี request_id) ไม่มีการจับคู่ของเครื่อง+คนนี้ตั้งแต่วันอนุมัติ
 * ใบที่ขอหลายเครื่อง: เครื่องนี้เป็นเครื่องแรกหรือเครื่องเพิ่มของใบก็ได้
 */
const findUnpairedRequest = async (conn: PoolConnection, deviceId: number, employeeId: number) => {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT r.id
       FROM ${REQUEST_DEVICE_SQL} x JOIN device_requests r ON r.id = x.request_id
      WHERE r.status = 'APPROVED' AND r.employee_id = ?
        AND r.request_type <> 'RETURN'
        AND NOT ${devicePairedSql('x.device_id', 'r')}
      ORDER BY r.reviewed_at DESC, r.id DESC
      LIMIT 1`,
    [deviceId, deviceId, employeeId],
  );
  return (rows[0]?.id as number | undefined) ?? null;
};

/**
 * ใบขอที่อ้างถึงต้องอนุมัติแล้ว เป็นของพนักงานคนนี้ IT เลือกอุปกรณ์ชิ้นนี้ไว้ตอนออกใบ
 * และเครื่องนี้ยังไม่เคยถูกจับคู่ตามใบนี้ (เครื่องหนึ่งของใบจับคู่ได้ครั้งเดียว แม้การจับคู่เดิมคืนไปแล้ว)
 * คืนกำหนดคืนของการจับคู่: ใบยืม = ค่าที่ IT แก้ตอนจับคู่ หรือกำหนดคืนตามใบ ใบอื่น = null
 */
const requestDueDate = async (
  conn: PoolConnection,
  requestId: number,
  deviceId: number,
  employeeId: number,
  assignedAt: string,
  dueOverride: string | null | undefined,
) => {
  // ล็อกใบไว้ กัน IT อีกคนยกเลิกใบนี้พร้อมกับจับคู่
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT request_no, request_type, DATE_FORMAT(return_due, '%Y-%m-%d') AS return_due,
            EXISTS (SELECT 1 FROM device_assignments a WHERE a.request_id = r.id AND a.device_id = ?) AS paired
       FROM device_requests r
      WHERE id = ? AND status = 'APPROVED' AND employee_id = ? AND request_type <> 'TRANSFER'
        AND (receipt_device_id = ?
             OR EXISTS (SELECT 1 FROM device_request_items i WHERE i.request_id = r.id AND i.device_id = ?))
        FOR UPDATE`,
    [deviceId, requestId, employeeId, deviceId, deviceId],
  );
  const r = rows[0];
  if (!r) throw badRequest('ใบขอที่อ้างถึงไม่ตรงกับอุปกรณ์/พนักงาน หรือยังไม่อนุมัติ');
  const isBorrow = r.request_type === 'BORROW';
  if (r.paired) {
    throw badRequest(
      isBorrow
        ? `ใบยืม ${r.request_no} จับคู่ไปแล้ว ยืมใหม่ต้องส่งใบยืมใหม่`
        : `${docName(r.request_type)} ${r.request_no} จับคู่ไปแล้ว`,
    );
  }
  if (!isBorrow) return null;
  const due = dueOverride || (r.return_due as string | null);
  if (!due) throw badRequest('กรุณาระบุกำหนดคืน');
  if (due < assignedAt) throw badRequest('กำหนดคืนต้องไม่ก่อนวันที่เบิก กรุณาแก้กำหนดคืน');
  return due;
};

/** จับคู่ล่วงหน้าได้ไม่เกินกี่วัน (เช่น เตรียมเครื่องให้พนักงานที่กำลังจะเริ่มงาน) */
const MAX_ADVANCE_DAYS = 30;
/** เลื่อนกำหนดคืนได้ไม่เกินกี่วันจากวันนี้ */
const MAX_EXTEND_DAYS = 365;

const assertAssignedAt = (assignedAt: string) => {
  if (assignedAt > dayThai(MAX_ADVANCE_DAYS)) {
    throw badRequest(`วันที่เบิกล่วงหน้าได้ไม่เกิน ${MAX_ADVANCE_DAYS} วัน`);
  }
};

// วันที่คืนต้องไม่ก่อนวันที่เบิก และไม่เกินวันนี้ (รูปแบบ YYYY-MM-DD เทียบแบบข้อความได้)
// ยกเว้นจับคู่ล่วงหน้าแล้วคืนก่อนถึงวันเบิก: ใช้วันที่เบิกเป็นวันที่คืนได้
export const assertReturnedAt = (assignedAt: string, returnedAt: string) => {
  if (returnedAt < assignedAt) throw badRequest('วันที่คืนต้องไม่ก่อนวันที่เบิก');
  if (returnedAt > todayThai() && returnedAt !== assignedAt) {
    throw badRequest('วันที่คืนต้องไม่เกินวันนี้');
  }
};

/**
 * เปลี่ยนกำหนดคืนของการยืมที่ยังไม่คืน เก็บวันเดิม/วันใหม่/เหตุผล/คนที่เปลี่ยนในประวัติ
 * ใช้ทั้งตอน IT เปลี่ยนเอง และตอนอนุมัติคำขอขยายเวลาของพนักงาน ต้องเรียกใน transaction
 */
export const applyDueChange = async (
  conn: PoolConnection,
  id: number,
  due: string,
  reason: string,
  user: FastifyRequest['user'],
) => {
  // ล็อกแถวไว้ วันเดิมในประวัติจะถูกต้องแม้แก้พร้อมกัน 2 คน
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT DATE_FORMAT(assigned_at, '%Y-%m-%d') AS assigned_at, returned_at,
            DATE_FORMAT(due_date, '%Y-%m-%d') AS due_date
       FROM device_assignments WHERE id = ? FOR UPDATE`,
    [id],
  );
  const row = rows[0];
  if (!row) throw notFound('ไม่พบรายการเบิก-จ่าย');
  if (!row.due_date) throw conflict('รายการนี้ไม่ใช่การยืม จึงไม่มีกำหนดคืน');
  if (row.returned_at) throw conflict('อุปกรณ์นี้คืนแล้ว เปลี่ยนกำหนดคืนไม่ได้');
  if (due === row.due_date) throw badRequest('กำหนดคืนใหม่ต้องไม่ใช่วันเดิม');
  if (due < todayThai()) throw badRequest('กำหนดคืนต้องไม่ก่อนวันนี้');
  if (due < row.assigned_at) throw badRequest('กำหนดคืนต้องไม่ก่อนวันที่เบิก');
  // ใบยืมที่กำหนดคืนไกลกว่านี้อยู่แล้ว ร่นเข้ามาได้ทุกวัน
  if (due > dayThai(MAX_EXTEND_DAYS) && due > row.due_date) {
    throw badRequest('เลื่อนกำหนดคืนได้ไม่เกิน 1 ปีจากวันนี้');
  }
  await conn.execute('UPDATE device_assignments SET due_date = ? WHERE id = ?', [due, id]);
  await conn.execute(
    `INSERT INTO assignment_due_changes
       (assignment_id, old_due, new_due, reason, changed_by, changed_by_name)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      id,
      row.due_date,
      due,
      reason,
      user?.id ?? null,
      user ? `${user.first_name} ${user.last_name}` : null,
    ],
  );
};

const assignmentsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async (req) => {
    const [rows] = await pool.query<RowDataPacket[]>(
      `${SELECT_SQL} ORDER BY da.returned_at IS NOT NULL, da.assigned_at DESC, da.id DESC`,
    );
    return rows.map((row) => hideDeviceInternal(decryptRow('devices', row), req.user));
  });

  app.post<{ Body: AssignmentBody }>(
    '/',
    {
      schema: {
        body: createBody(
          {
            ...bodyProps,
            request_id: { type: ['integer', 'null'], minimum: 1, maximum: ID_MAX },
            due_date: nullableDate,
          },
          ['device_id', 'employee_id', 'assigned_at'],
        ),
      },
    },
    async (req, reply) => {
      const { device_id: deviceId, employee_id: employeeId } = req.body as Required<AssignmentBody>;
      const assignedAt = req.body.assigned_at!;
      assertAssignedAt(assignedAt);
      if (req.body.returned_at) assertReturnedAt(assignedAt, req.body.returned_at);
      const id = await withTransaction(async (conn) => {
        await assertAssignable(conn, deviceId, employeeId);
        await assertRequestDocsComplete(conn, deviceId, employeeId);
        // ไม่ได้อ้างใบมา: ผูกกับใบเบิก/ยืมที่รอจับคู่เครื่องนี้ให้คนนี้อยู่ (ถ้ามี)
        const requestId =
          req.body.request_id ?? (await findUnpairedRequest(conn, deviceId, employeeId));
        const dueDate = requestId
          ? await requestDueDate(conn, requestId, deviceId, employeeId, assignedAt, req.body.due_date)
          : null;
        const row = { ...req.body, request_id: requestId, due_date: dueDate };
        return insertRow('device_assignments', row, INSERT_COLUMNS, conn).catch((err) =>
          rethrowDbError(err, DB_MESSAGES),
        );
      });
      return reply.code(201).send(await findAssignment(id));
    },
  );

  app.patch<{ Params: { id: number }; Body: AssignmentBody }>(
    '/:id',
    { schema: { params: idParams, body: patchBody(bodyProps) } },
    async (req) => {
      const current = await findAssignment(req.params.id);
      if (!current) throw notFound('ไม่พบรายการเบิก-จ่าย');
      // การจับคู่จากใบ: เปลี่ยนพนักงานหรืออุปกรณ์ไม่ได้ (ให้บันทึกคืนแล้วจับคู่ใหม่ ประวัติจะถูกต้อง)
      const changed =
        (req.body.device_id !== undefined && req.body.device_id !== current.device_id) ||
        (req.body.employee_id !== undefined && req.body.employee_id !== current.employee_id);
      if (current.request_id && changed) {
        throw badRequest(
          `การจับคู่นี้มาจากใบ ${current.request_no} เปลี่ยนพนักงานหรืออุปกรณ์ไม่ได้ ให้บันทึกคืนแล้วจับคู่ใหม่`,
        );
      }
      if (current.due_date && req.body.assigned_at && req.body.assigned_at > current.due_date) {
        throw badRequest('วันที่เบิกต้องไม่หลังกำหนดคืน');
      }
      // ตรวจวันที่เฉพาะตอนที่เปลี่ยน (ข้อมูลเดิมที่ลงวันอนาคตไว้ยังแก้ช่องอื่นได้)
      const assignedAt = req.body.assigned_at ?? current.assigned_at;
      const returnedAt =
        req.body.returned_at === undefined ? current.returned_at : req.body.returned_at;
      if (req.body.assigned_at) assertAssignedAt(req.body.assigned_at);
      if (returnedAt && (req.body.assigned_at || req.body.returned_at)) {
        assertReturnedAt(assignedAt, returnedAt);
      }
      // ตรวจเฉพาะตอนเปลี่ยนอุปกรณ์หรือพนักงาน ส่วนการบันทึกคืน (returned_at) ต้องทำได้เสมอ
      // แม้พนักงานจะลาออกหรืออุปกรณ์ส่งซ่อมไปแล้ว
      await withTransaction(async (conn) => {
        await assertAssignable(conn, req.body.device_id, req.body.employee_id);
        await updateRow('device_assignments', req.params.id, req.body, COLUMNS, conn).catch((err) =>
          rethrowDbError(err, DB_MESSAGES),
        );
      });
      return findAssignment(req.params.id);
    },
  );

  // ประวัติการเปลี่ยนกำหนดคืน (ใหม่สุดก่อน) ทุกแผนกดูได้เหมือนรายการจับคู่
  app.get<{ Params: { id: number } }>(
    '/:id/due-changes',
    { schema: { params: idParams } },
    async (req) => {
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT id, DATE_FORMAT(old_due, '%Y-%m-%d') AS old_due, DATE_FORMAT(new_due, '%Y-%m-%d') AS new_due,
                reason, changed_by_name, DATE_FORMAT(changed_at, '%Y-%m-%d %H:%i') AS changed_at
           FROM assignment_due_changes WHERE assignment_id = ? ORDER BY id DESC`,
        [req.params.id],
      );
      return rows;
    },
  );

  // IT เปลี่ยนกำหนดคืนของการยืมที่ยังไม่คืน (เช่น ผู้ยืมโทรขอยืมต่อ) ไม่ต้องส่งใบยืมใหม่
  // ต้องมีเหตุผล เก็บวันเดิม/วันใหม่/คนที่เปลี่ยนไว้ในประวัติ
  app.patch<{ Params: { id: number }; Body: { due_date: string; reason: string } }>(
    '/:id/due-date',
    {
      schema: {
        params: idParams,
        body: createBody({ due_date: date, reason: text(255) }, ['due_date', 'reason']),
      },
    },
    async (req) => {
      const { id } = req.params;
      const due = req.body.due_date;
      const reason = requireReason(req.body.reason);
      await withTransaction((conn) => applyDueChange(conn, id, due, reason, req.user));
      return findAssignment(id);
    },
  );
};

export default assignmentsRoutes;
