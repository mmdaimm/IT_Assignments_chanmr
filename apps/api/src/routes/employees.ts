import type { FastifyPluginAsync } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { pool } from '../db';
import { decryptRow } from '../lib/crypto';
import { hideDeviceInternal } from '../lib/device-privacy';
import { DB_ERR, conflict, notFound, rethrowDbError } from '../lib/http';
import { importRoute, importRows } from '../lib/import';
import { createBody, idParams, nullableText, patchBody, text } from '../lib/schema';
import { count, insertRow, updateRow, withTransaction } from '../lib/sql';
import { cleanBody } from '../lib/text';
import { assertContactUnique } from '../lib/contact';
import { assertLocationSelectable } from '../lib/location';
import { cancelOpenWork, handOverIssuedRequests, notifyTransfersCancelled } from '../lib/employee-leave';
import { MANAGER_DEPARTMENT, canManage, endAllSessions, type SessionUser } from '../lib/auth';

type EmployeeInput = {
  employee_code: string;
  first_name: string;
  last_name: string;
  department?: string | null;
  location?: string | null;
  email?: string | null;
  phone?: string | null;
  status?: 'ACTIVE' | 'INACTIVE';
};

// ไม่ส่ง line_user_id ออกไป ส่งแค่ว่าผูกแล้วหรือยัง
const SELECT_COLUMNS =
  'id, employee_code, first_name, last_name, department, location, email, phone, status, created_at, updated_at, ' +
  '(line_user_id IS NOT NULL) AS line_linked, line_display_name, line_linked_at';

// MySQL คืน (x IS NOT NULL) เป็น 0/1 แปลงเป็น boolean
const withLineFlag = <T extends RowDataPacket>(row: T) => ({ ...row, line_linked: row.line_linked === 1 });

/**
 * เบอร์โทรและสถานะการผูก LINE เห็นได้เฉพาะแผนก IT เพราะรหัสพนักงาน + เบอร์โทรใช้ยืนยันตัวตอนผูก LINE
 * (ถ้าคนอื่นรู้ว่าใครยังไม่ผูก จะเอา LINE ตัวเองไปผูกแทนได้) ข้อมูลของตัวเองดูได้ที่ GET /profile
 */
const hidePrivate = <T extends RowDataPacket>(row: T, user: SessionUser | null) => {
  if (canManage(user)) return row;
  const { line_linked, line_display_name, line_linked_at, ...rest } = row;
  return { ...rest, phone: null };
};

const STATUS = { type: 'string', enum: ['ACTIVE', 'INACTIVE'] } as const;

// ใช้เป็น schema ตรวจ input และเป็น whitelist ชื่อคอลัมน์ที่อนุญาตให้บันทึก
const bodyProps = {
  employee_code: text(20),
  first_name: text(100),
  last_name: text(100),
  department: nullableText(100),
  location: nullableText(100),
  email: nullableText(255),
  phone: nullableText(20),
  status: STATUS,
} as const;

const COLUMNS = Object.keys(bodyProps);

/** ช่องที่เว้นว่างไม่ได้ (ชื่อที่แสดงใน error) */
const REQUIRED = { employee_code: 'รหัสพนักงาน', first_name: 'ชื่อ', last_name: 'นามสกุล' };

/**
 * ต้องเหลือพนักงานแผนก IT ที่ยังทำงานอยู่อย่างน้อย 1 คน ไม่งั้นไม่มีใครจัดการระบบได้และแก้กลับจากหน้าเว็บไม่ได้
 * ล็อกรายชื่อ IT ไว้ กัน IT 2 คนย้ายกันออกพร้อมกัน
 */
const assertNotLastManager = async (conn: PoolConnection, id: number) => {
  const [rows] = await conn.query<RowDataPacket[]>(
    "SELECT id FROM employees WHERE status = 'ACTIVE' AND UPPER(TRIM(department)) = ? FOR UPDATE",
    [MANAGER_DEPARTMENT],
  );
  if (rows.length === 1 && rows[0].id === id) {
    throw conflict(
      `พนักงานคนนี้เป็นแผนก ${MANAGER_DEPARTMENT} คนสุดท้ายที่ยังทำงานอยู่ ย้ายแผนกหรือเปลี่ยนเป็นออกแล้วไม่ได้ ให้เพิ่มคนอื่นเข้าแผนก ${MANAGER_DEPARTMENT} ก่อน`,
    );
  }
};

const DB_MESSAGES = { [DB_ERR.DUPLICATE]: 'รหัสพนักงานนี้มีอยู่แล้ว' };

const findEmployee = async (id: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT ${SELECT_COLUMNS} FROM employees WHERE id = ?`,
    [id],
  );
  return rows[0] && withLineFlag(decryptRow('employees', rows[0]));
};

const employeesRoutes: FastifyPluginAsync = async (app) => {
  // รายชื่อพนักงาน + จำนวนอุปกรณ์ที่ถืออยู่ตอนนี้ (ค้นหาด้วย ?q= และกรองด้วย ?status=)
  app.get<{ Querystring: { status?: 'ACTIVE' | 'INACTIVE'; q?: string } }>(
    '/',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: { status: STATUS, q: { type: 'string', maxLength: 100 } },
        },
      },
    },
    async (req) => {
      const where: string[] = [];
      const params: string[] = [];
      if (req.query.status) {
        where.push('e.status = ?');
        params.push(req.query.status);
      }
      if (req.query.q) {
        where.push('(e.employee_code LIKE ? OR e.first_name LIKE ? OR e.last_name LIKE ?)');
        // escape ตัวอักษรพิเศษของ LIKE ให้ค้นหาตามตัวอักษรจริง
        const like = `%${req.query.q.replace(/[\\%_]/g, '\\$&')}%`;
        params.push(like, like, like);
      }
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT e.id, e.employee_code, e.first_name, e.last_name, e.department,
                e.location, e.email, e.phone, e.status,
                (e.line_user_id IS NOT NULL) AS line_linked,
                COUNT(a.id) AS device_count
         FROM employees e
         LEFT JOIN device_assignments a
                ON a.employee_id = e.id AND a.returned_at IS NULL
         ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
         GROUP BY e.id
         ORDER BY e.employee_code`,
        params,
      );
      return rows.map((row) => hidePrivate(withLineFlag(decryptRow('employees', row)), req.user));
    },
  );

  // พนักงานคนเดียว + อุปกรณ์ที่ถืออยู่
  app.get<{ Params: { id: number } }>(
    '/:id',
    { schema: { params: idParams } },
    async (req) => {
      const employee = await findEmployee(req.params.id);
      if (!employee) throw notFound('ไม่พบพนักงาน');

      const [devices] = await pool.query<RowDataPacket[]>(
        `SELECT a.id AS assignment_id, a.assigned_at, a.due_date,
                d.id AS device_id, d.asset_code, d.device_name, d.device_type, d.brand, d.model,
                d.serial_number, d.teamview_id
         FROM device_assignments a
         JOIN devices d ON d.id = a.device_id
         WHERE a.employee_id = ? AND a.returned_at IS NULL
         ORDER BY a.assigned_at`,
        [req.params.id],
      );
      return {
        ...hidePrivate(employee, req.user),
        devices: devices.map((d) => hideDeviceInternal(decryptRow('devices', d), req.user)),
      };
    },
  );

  // เพิ่มพนักงาน
  app.post<{ Body: EmployeeInput }>(
    '/',
    { schema: { body: createBody(bodyProps, ['employee_code', 'first_name', 'last_name']) } },
    async (req, reply) => {
      const body = cleanBody(req.body, REQUIRED);
      const id = await withTransaction(async (conn) => {
        await assertLocationSelectable(conn, body.location, null);
        await assertContactUnique(conn, body, null, true);
        return insertRow('employees', body, COLUMNS, conn);
      }).catch((err) => rethrowDbError(err, DB_MESSAGES));
      return reply.code(201).send(await findEmployee(id));
    },
  );

  // นำเข้าหลายคนจาก Excel (รหัสที่มีอยู่แล้วข้าม)
  app.post<{ Body: { rows: EmployeeInput[] } }>(
    '/import',
    importRoute(bodyProps, ['employee_code', 'first_name', 'last_name']),
    async (req, reply) =>
      reply.code(201).send(
        await importRows(req.body.rows, REQUIRED, async (conn, row) => {
          // เบอร์/อีเมลซ้ำกับคนที่มีอยู่แล้วหรือแถวก่อนหน้าในไฟล์ = ไม่นำเข้าทั้งไฟล์ (บอกเลขแถว)
          await assertContactUnique(conn, row, null, true);
          return insertRow('employees', row, COLUMNS, conn);
        }),
      ),
  );

  // แก้ไขข้อมูล (ส่งมาเฉพาะช่องที่ต้องการแก้) / ลาออกให้ตั้ง status เป็น INACTIVE
  app.patch<{ Params: { id: number }; Body: Partial<EmployeeInput> }>(
    '/:id',
    { schema: { params: idParams, body: patchBody(bodyProps) } },
    async (req) => {
      const { id } = req.params;
      const body = cleanBody(req.body, REQUIRED);
      const leavesManagers =
        body.status === 'INACTIVE' ||
        (body.department !== undefined && body.department?.toUpperCase() !== MANAGER_DEPARTMENT);
      const cancelledTransfers = await withTransaction(async (conn) => {
        if (leavesManagers) await assertNotLastManager(conn, id);
        const [before] = await conn.query<RowDataPacket[]>(
          'SELECT status, department, location FROM employees WHERE id = ? FOR UPDATE',
          [id],
        );
        if (!before[0]) throw notFound('ไม่พบพนักงาน');
        await assertLocationSelectable(conn, body.location, before[0].location);
        await assertContactUnique(conn, body, id, true);
        const found = await updateRow('employees', id, body, COLUMNS, conn).catch((err) =>
          rethrowDbError(err, DB_MESSAGES),
        );
        if (found === 0) throw notFound('ไม่พบพนักงาน');

        const wasActive = before[0].status === 'ACTIVE';
        const wasIT = String(before[0].department ?? '').trim().toUpperCase() === MANAGER_DEPARTMENT;
        const leaving = wasActive && body.status === 'INACTIVE';
        // คน IT ออกจากแผนก IT: ใบที่ออกไว้ให้คนที่ทำรายการรับต่อ
        if (wasIT && leavesManagers) await handOverIssuedRequests(conn, id, req.user ?? null);
        // ลาออก: ยกเลิกใบขอและคำขอขยายเวลาที่ค้างอยู่
        return leaving ? cancelOpenWork(conn, id, req.user ?? null) : [];
      });
      // ลาออก: ออกจากระบบทุกเครื่อง (กลับมาทำงานใหม่ cookie เก่าที่ค้างในเครื่องไหนก็ใช้ไม่ได้)
      if (body.status === 'INACTIVE') await endAllSessions(id);
      await notifyTransfersCancelled(cancelledTransfers, req.user?.id);
      return findEmployee(id);
    },
  );

  // ยกเลิกการผูก LINE (เช่น พนักงานเปลี่ยนบัญชี LINE) และให้ออกจากระบบทุกเครื่อง
  app.delete<{ Params: { id: number } }>(
    '/:id/line',
    { schema: { params: idParams } },
    async (req) => {
      const [res] = await pool.execute<ResultSetHeader>(
        `UPDATE employees
         SET line_user_id = NULL, line_display_name = NULL, line_picture_url = NULL, line_linked_at = NULL
         WHERE id = ?`,
        [req.params.id],
      );
      if (res.affectedRows === 0) throw notFound('ไม่พบพนักงาน');
      await endAllSessions(req.params.id);
      return findEmployee(req.params.id);
    },
  );

  // ลบถาวร: เฉพาะพนักงานที่ออกแล้ว (INACTIVE) และไม่เคยมีประวัติการเบิกอุปกรณ์
  // (เก็บประวัติเบิก-คืนไว้เสมอ ไม่ลบตามไปด้วย)
  app.delete<{ Params: { id: number } }>(
    '/:id',
    { schema: { params: idParams } },
    async (req, reply) => {
      const { id } = req.params;
      const employee = await findEmployee(id);
      if (!employee) throw notFound('ไม่พบพนักงาน');
      if (employee.status !== 'INACTIVE') {
        throw conflict('ต้องเปลี่ยนสถานะพนักงานเป็นออกแล้วก่อน จึงจะลบออกจากระบบได้');
      }

      const historyMsg = (n: number) =>
        `พนักงานคนนี้มีประวัติการเบิกอุปกรณ์ ${n} รายการ ไม่สามารถลบได้ (เก็บไว้เป็นประวัติ)`;
      const n = await count('SELECT COUNT(*) AS n FROM device_assignments WHERE employee_id = ?', [id]);
      if (n > 0) throw conflict(historyMsg(n));
      const r = await count('SELECT COUNT(*) AS n FROM device_requests WHERE employee_id = ?', [id]);
      if (r > 0) {
        throw conflict(`พนักงานคนนี้มีใบขออุปกรณ์ ${r} รายการ ไม่สามารถลบได้ (เก็บไว้เป็นประวัติ)`);
      }

      // มีการเบิกให้พนักงานคนนี้ระหว่างที่ตรวจกับลบ: foreign key กันไว้ให้
      await pool
        .execute('DELETE FROM employees WHERE id = ?', [id])
        .catch((err) => rethrowDbError(err, { [DB_ERR.REFERENCED]: historyMsg(1) }));
      return reply.code(204).send();
    },
  );
};

export default employeesRoutes;
