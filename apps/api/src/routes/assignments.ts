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
import { cleanBody, requireReason, stripText } from '../lib/text';

const SELECT_SQL = `
  SELECT
    da.id,
    da.device_id,
    da.employee_id,
    da.site_location,
    da.site_spot,
    da.site_requester,
    DATE_FORMAT(da.assigned_at, '%Y-%m-%d') AS assigned_at,
    DATE_FORMAT(da.returned_at, '%Y-%m-%d') AS returned_at,
    da.return_condition,
    da.returned_by_name,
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
  LEFT JOIN employees e ON e.id = da.employee_id
  LEFT JOIN device_requests r ON r.id = da.request_id
`;

/** สภาพตอนรับคืนจากไซต์ → สถานะเครื่องหลังรับคืน (ชำรุด = ส่งซ่อม · สูญหาย = ปลดระวาง) */
const RETURN_CONDITIONS = ['GOOD', 'DAMAGED', 'LOST'] as const;
type ReturnCondition = (typeof RETURN_CONDITIONS)[number];
const DEVICE_STATUS_AFTER: Record<ReturnCondition, string | null> = {
  GOOD: null,
  DAMAGED: 'REPAIR',
  LOST: 'RETIRED',
};
const conditionSchema = { type: 'string', enum: RETURN_CONDITIONS } as const;

// ใช้เป็น schema ตรวจ input และเป็น whitelist ชื่อคอลัมน์ที่อนุญาตให้บันทึก
const bodyProps = {
  device_id: idParams.properties.id,
  employee_id: idParams.properties.id,
  assigned_at: date,
  returned_at: nullableDate,
  note: nullableText(255),
  // จับคู่กับไซต์งาน (แทน employee_id): จุดติดตั้ง และชื่อคนที่ไซต์ที่ร้องขอ (ข้อความ ไม่ต้องเซ็น)
  site_location: nullableText(100),
  site_spot: nullableText(100),
  site_requester: nullableText(100),
} as const;

// แก้ไขได้เฉพาะช่องเหล่านี้ (request_id ตั้งตอนสร้างจากใบขอเท่านั้น due_date แก้ผ่าน PATCH /:id/due-date)
const COLUMNS = Object.keys(bodyProps);
// ตอนสร้าง: + ใบขอที่มา และกำหนดคืน (ระบบตั้งจากใบยืม ไม่รับจาก client)
const INSERT_COLUMNS = [...COLUMNS, 'request_id', 'due_date'];

type AssignmentBody = {
  device_id?: number;
  employee_id?: number;
  site_location?: string | null;
  site_spot?: string | null;
  site_requester?: string | null;
  /** รับคืนจากไซต์: สภาพเครื่องตอนรับ (ไม่ส่ง = ปกติ) */
  return_condition?: ReturnCondition;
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

/**
 * ไซต์งานที่จะจับคู่ต้องมีในหน้าตั้งค่า (สถานที่) และยังไม่ปิดโครงการ คืนชื่อตามที่ตั้งไว้ (ตัวพิมพ์ตรงกับตั้งค่า)
 * FOR SHARE กันปิดโครงการพร้อมกับจับคู่
 */
const activeSite = async (conn: PoolConnection, name: string) => {
  const [rows] = await conn.query<RowDataPacket[]>(
    "SELECT value, is_active FROM setting_options WHERE category = 'LOCATION' AND value = ? FOR SHARE",
    [name],
  );
  const site = rows[0];
  if (!site) throw badRequest('ไม่พบไซต์งานนี้ในหน้าตั้งค่า (สถานที่)');
  if (!site.is_active) throw badRequest(`ไซต์ "${site.value}" ปิดโครงการแล้ว จับคู่อุปกรณ์เพิ่มไม่ได้`);
  return site.value as string;
};

/** เครื่องที่ IT เลือกไว้ให้ใบเบิก/ยืมที่อนุมัติแล้วและยังไม่จับคู่ จับคู่กับไซต์ไม่ได้ (กันเครื่องที่จองไว้หายไปอยู่ไซต์) */
const assertNotReserved = async (conn: PoolConnection, deviceId: number) => {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT r.request_no, r.requester_name
       FROM ${REQUEST_DEVICE_SQL} x JOIN device_requests r ON r.id = x.request_id
      WHERE r.status = 'APPROVED' AND NOT ${devicePairedSql('x.device_id', 'r')}
      ORDER BY r.id LIMIT 1`,
    [deviceId, deviceId],
  );
  if (rows[0]) {
    throw badRequest(
      `อุปกรณ์นี้ถูกเลือกไว้ให้ใบ ${rows[0].request_no} ของ ${rows[0].requester_name} ที่อนุมัติแล้ว กรุณาเลือกเครื่องอื่น หรือยกเลิกใบนั้นก่อน`,
    );
  }
};

/**
 * บันทึกสภาพและ IT ที่รับคืนจากไซต์ แล้วเปลี่ยนสถานะเครื่องตามสภาพ (ชำรุด = ส่งซ่อม · สูญหาย = ปลดระวาง)
 * ต้องเรียกใน transaction หลังตั้ง returned_at แล้ว
 */
const markSiteReturned = async (
  conn: PoolConnection,
  id: number,
  deviceId: number,
  condition: ReturnCondition,
  user: FastifyRequest['user'],
) => {
  await conn.execute(
    'UPDATE device_assignments SET return_condition = ?, returned_by = ?, returned_by_name = ? WHERE id = ?',
    [condition, user?.id ?? null, user ? `${user.first_name} ${user.last_name}` : null, id],
  );
  const status = DEVICE_STATUS_AFTER[condition];
  if (status) {
    await conn.execute("UPDATE devices SET status = ? WHERE id = ? AND status <> 'RETIRED'", [status, deviceId]);
  }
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
          ['device_id', 'assigned_at'],
        ),
      },
    },
    async (req, reply) => {
      const body = cleanBody(req.body, {});
      const deviceId = body.device_id!;
      const assignedAt = body.assigned_at!;
      assertAssignedAt(assignedAt);
      if (body.returned_at) assertReturnedAt(assignedAt, body.returned_at);
      const toSite = !!body.site_location;
      if (toSite === (body.employee_id != null)) {
        throw badRequest('กรุณาเลือกพนักงานหรือไซต์งานอย่างใดอย่างหนึ่ง');
      }
      if (!toSite && (body.site_spot || body.site_requester)) {
        throw badRequest('จุดติดตั้งและผู้ร้องขอใช้กับการจับคู่ไซต์งานเท่านั้น');
      }

      const id = await withTransaction(async (conn) => {
        // ไซต์งาน: IT บันทึกตรง ไม่มีใบขอ ไม่มีกำหนดคืน ไม่มีคนเซ็นรับ
        if (toSite) {
          if (body.request_id || body.due_date) {
            throw badRequest('การจับคู่กับไซต์งานไม่มีใบขอหรือกำหนดคืน');
          }
          // รับคืนต้องผ่านการรับคืนจากไซต์ (เก็บสภาพและ IT ที่รับ)
          if (body.returned_at) throw badRequest('จับคู่กับไซต์งานแล้วค่อยรับคืนจากไซต์ ใส่วันที่คืนตอนจับคู่ไม่ได้');
          await assertAssignable(conn, deviceId);
          await assertNotReserved(conn, deviceId);
          const site = await activeSite(conn, body.site_location!);
          const row = { ...body, site_location: site, employee_id: null, request_id: null, due_date: null };
          return insertRow('device_assignments', row, INSERT_COLUMNS, conn).catch((err) =>
            rethrowDbError(err, DB_MESSAGES),
          );
        }

        const employeeId = body.employee_id!;
        await assertAssignable(conn, deviceId, employeeId);
        await assertRequestDocsComplete(conn, deviceId, employeeId);
        // ไม่ได้อ้างใบมา: ผูกกับใบเบิก/ยืมที่รอจับคู่เครื่องนี้ให้คนนี้อยู่ (ถ้ามี)
        const requestId = body.request_id ?? (await findUnpairedRequest(conn, deviceId, employeeId));
        const dueDate = requestId
          ? await requestDueDate(conn, requestId, deviceId, employeeId, assignedAt, body.due_date)
          : null;
        const row = {
          ...body,
          site_location: null,
          site_spot: null,
          site_requester: null,
          request_id: requestId,
          due_date: dueDate,
        };
        return insertRow('device_assignments', row, INSERT_COLUMNS, conn).catch((err) =>
          rethrowDbError(err, DB_MESSAGES),
        );
      });
      return reply.code(201).send(await findAssignment(id));
    },
  );

  app.patch<{ Params: { id: number }; Body: AssignmentBody }>(
    '/:id',
    {
      schema: {
        params: idParams,
        body: patchBody({ ...bodyProps, return_condition: conditionSchema }),
      },
    },
    async (req) => {
      const body = cleanBody(req.body, {});
      const current = await findAssignment(req.params.id);
      if (!current) throw notFound('ไม่พบรายการเบิก-จ่าย');
      const isSite = current.site_location != null;
      const deviceChanged = body.device_id !== undefined && body.device_id !== current.device_id;
      if (isSite) {
        // ไซต์งาน: เปลี่ยนเครื่อง ย้ายไซต์ หรือเปลี่ยนเป็นพนักงานไม่ได้ (รับคืนแล้วจับคู่ใหม่ ประวัติจะถูกต้อง)
        if (deviceChanged || body.employee_id !== undefined) {
          throw badRequest('รายการนี้จับคู่กับไซต์งาน เปลี่ยนอุปกรณ์หรือเปลี่ยนเป็นพนักงานไม่ได้ ให้รับคืนแล้วจับคู่ใหม่');
        }
        if (
          body.site_location !== undefined &&
          String(body.site_location ?? '').toLowerCase() !== String(current.site_location).toLowerCase()
        ) {
          throw badRequest('ย้ายไซต์ไม่ได้ ให้รับคืนจากไซต์เดิมแล้วจับคู่กับไซต์ใหม่');
        }
        if (current.returned_at && body.returned_at === null) {
          throw badRequest('รับคืนจากไซต์แล้ว ยกเลิกการรับคืนไม่ได้ ให้จับคู่ใหม่');
        }
      } else {
        if (body.site_location || body.site_spot || body.site_requester) {
          throw badRequest('รายการนี้จับคู่กับพนักงาน ใส่ข้อมูลไซต์งานไม่ได้');
        }
        if (body.return_condition) throw badRequest('สภาพตอนคืนใช้กับการรับคืนจากไซต์เท่านั้น');
        // การจับคู่จากใบ: เปลี่ยนพนักงานหรืออุปกรณ์ไม่ได้ (ให้บันทึกคืนแล้วจับคู่ใหม่ ประวัติจะถูกต้อง)
        const changed =
          deviceChanged || (body.employee_id !== undefined && body.employee_id !== current.employee_id);
        if (current.request_id && changed) {
          throw badRequest(
            `การจับคู่นี้มาจากใบ ${current.request_no} เปลี่ยนพนักงานหรืออุปกรณ์ไม่ได้ ให้บันทึกคืนแล้วจับคู่ใหม่`,
          );
        }
      }
      if (current.due_date && body.assigned_at && body.assigned_at > current.due_date) {
        throw badRequest('วันที่เบิกต้องไม่หลังกำหนดคืน');
      }
      // ตรวจวันที่เฉพาะตอนที่เปลี่ยน (ข้อมูลเดิมที่ลงวันอนาคตไว้ยังแก้ช่องอื่นได้)
      const assignedAt = body.assigned_at ?? current.assigned_at;
      const returnedAt = body.returned_at === undefined ? current.returned_at : body.returned_at;
      if (body.assigned_at) assertAssignedAt(body.assigned_at);
      if (returnedAt && (body.assigned_at || body.returned_at)) {
        assertReturnedAt(assignedAt, returnedAt);
      }
      const returning = !current.returned_at && !!body.returned_at;
      const siteReturn = isSite && returning;
      // ตรวจเฉพาะตอนเปลี่ยนอุปกรณ์หรือพนักงาน ส่วนการบันทึกคืน (returned_at) ต้องทำได้เสมอ
      // แม้พนักงานจะลาออกหรืออุปกรณ์ส่งซ่อมไปแล้ว
      await withTransaction(async (conn) => {
        if (returning) {
          // ล็อกอุปกรณ์ก่อนรายการ (ลำดับเดียวกับรับคืนทั้งชุด) แล้วตรวจซ้ำ กัน IT 2 คนรับคืนรายการเดียวกันพร้อมกัน
          await conn.query('SELECT id FROM devices WHERE id = ? FOR UPDATE', [current.device_id]);
          const [locked] = await conn.query<RowDataPacket[]>(
            'SELECT returned_at FROM device_assignments WHERE id = ? FOR UPDATE',
            [current.id],
          );
          if (!locked[0] || locked[0].returned_at) {
            throw conflict('รายการนี้ถูกบันทึกคืนไปแล้ว กรุณาโหลดหน้าใหม่');
          }
        }
        await assertAssignable(conn, body.device_id, body.employee_id);
        // ไซต์งาน: ชื่อไซต์คงตามเดิม (กันส่งตัวพิมพ์ต่างมาทับ)
        const { site_location: _site, ...fields } = body;
        await updateRow('device_assignments', req.params.id, fields, COLUMNS, conn).catch((err) =>
          rethrowDbError(err, DB_MESSAGES),
        );
        if (siteReturn) {
          await markSiteReturned(conn, current.id, current.device_id, body.return_condition ?? 'GOOD', req.user);
        }
      });
      return findAssignment(req.params.id);
    },
  );

  // รับคืนจากไซต์ทีละหลายเครื่อง (เช่น ปิดโครงการแล้วส่งของกลับสำนักงานใหญ่) ไม่มีคนเซ็น เก็บสภาพและ IT ที่รับ
  app.post<{
    Body: { site_location: string; returned_at: string; items: { id: number; condition: ReturnCondition }[] };
  }>(
    '/site-return',
    {
      schema: {
        body: createBody(
          {
            site_location: text(100),
            returned_at: date,
            items: {
              type: 'array',
              minItems: 1,
              maxItems: 200,
              items: createBody({ id: idParams.properties.id, condition: conditionSchema }, ['id', 'condition']),
            },
          },
          ['site_location', 'returned_at', 'items'],
        ),
      },
    },
    async (req) => {
      const { returned_at: returnedAt, items } = req.body;
      const site = stripText(req.body.site_location).toLowerCase();
      const ids = [...new Set(items.map((i) => i.id))];
      if (ids.length !== items.length) throw badRequest('มีรายการซ้ำในการรับคืน');
      const stale = () =>
        conflict('บางรายการถูกรับคืนไปแล้ว หรือไม่ได้อยู่ที่ไซต์นี้ กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง');

      await withTransaction(async (conn) => {
        // ล็อกอุปกรณ์ก่อนรายการจับคู่เสมอ (ลำดับเดียวกับการจับคู่ กัน deadlock)
        const [pre] = await conn.query<RowDataPacket[]>(
          'SELECT device_id FROM device_assignments WHERE id IN (?)',
          [ids],
        );
        if (pre.length !== ids.length) throw stale();
        await conn.query('SELECT id FROM devices WHERE id IN (?) ORDER BY id FOR UPDATE', [
          pre.map((r) => r.device_id),
        ]);
        const [rows] = await conn.query<RowDataPacket[]>(
          `SELECT id, device_id, site_location, returned_at,
                  DATE_FORMAT(assigned_at, '%Y-%m-%d') AS assigned_at
             FROM device_assignments WHERE id IN (?) FOR UPDATE`,
          [ids],
        );
        for (const item of items) {
          const row = rows.find((r) => r.id === item.id);
          if (!row || row.returned_at || String(row.site_location ?? '').toLowerCase() !== site) throw stale();
          assertReturnedAt(row.assigned_at, returnedAt);
          await conn.execute('UPDATE device_assignments SET returned_at = ? WHERE id = ?', [returnedAt, row.id]);
          await markSiteReturned(conn, row.id, row.device_id, item.condition, req.user);
        }
      });
      const [saved] = await pool.query<RowDataPacket[]>(`${SELECT_SQL} WHERE da.id IN (?) ORDER BY da.id`, [ids]);
      return saved.map((row) => decryptRow('devices', row));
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
