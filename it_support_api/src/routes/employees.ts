import type { FastifyPluginAsync } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../db';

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

const COLUMNS =
  'id, employee_code, first_name, last_name, department, location, email, phone, status, created_at, updated_at';

const nullableText = (max: number) => ({ type: ['string', 'null'], maxLength: max });

// ใช้เป็น schema ตรวจ input และเป็น whitelist ชื่อคอลัมน์ที่อนุญาตให้แก้ด้วย
const bodyProps = {
  employee_code: { type: 'string', minLength: 1, maxLength: 20 },
  first_name: { type: 'string', minLength: 1, maxLength: 100 },
  last_name: { type: 'string', minLength: 1, maxLength: 100 },
  department: nullableText(100),
  location: nullableText(100),
  email: nullableText(255),
  phone: nullableText(20),
  status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
};

const idParams = {
  type: 'object',
  properties: { id: { type: 'integer', minimum: 1 } },
  required: ['id'],
};

const isDuplicate = (err: unknown) => (err as { code?: string }).code === 'ER_DUP_ENTRY';

const findEmployee = async (id: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT ${COLUMNS} FROM employees WHERE id = ?`,
    [id],
  );
  return rows[0];
};

const employeesRoutes: FastifyPluginAsync = async (app) => {
  // รายชื่อพนักงาน + จำนวนอุปกรณ์ที่ถืออยู่ตอนนี้ (ค้นหาด้วย ?q= และกรองด้วย ?status=)
  app.get<{ Querystring: { status?: 'ACTIVE' | 'INACTIVE'; q?: string } }>(
    '/',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
            q: { type: 'string', maxLength: 100 },
          },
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
        const like = `%${req.query.q}%`;
        params.push(like, like, like);
      }
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT e.id, e.employee_code, e.first_name, e.last_name, e.department,
                e.location, e.email, e.phone, e.status,
                COUNT(a.id) AS device_count
         FROM employees e
         LEFT JOIN device_assignments a
                ON a.employee_id = e.id AND a.returned_at IS NULL
         ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
         GROUP BY e.id
         ORDER BY e.employee_code`,
        params,
      );
      return rows;
    },
  );

  // พนักงานคนเดียว + อุปกรณ์ที่ถืออยู่
  app.get<{ Params: { id: number } }>(
    '/:id',
    { schema: { params: idParams } },
    async (req, reply) => {
      const employee = await findEmployee(req.params.id);
      if (!employee) return reply.code(404).send({ message: 'ไม่พบพนักงาน' });

      const [devices] = await pool.query<RowDataPacket[]>(
        `SELECT a.id AS assignment_id, a.assigned_at,
                d.id AS device_id, d.device_name, d.device_type, d.brand, d.model,
                d.serial_number, d.teamview_id
         FROM device_assignments a
         JOIN devices d ON d.id = a.device_id
         WHERE a.employee_id = ? AND a.returned_at IS NULL
         ORDER BY a.assigned_at`,
        [req.params.id],
      );
      return { ...employee, devices };
    },
  );

  // เพิ่มพนักงาน
  app.post<{ Body: EmployeeInput }>(
    '/',
    {
      schema: {
        body: {
          type: 'object',
          properties: bodyProps,
          required: ['employee_code', 'first_name', 'last_name'],
          additionalProperties: false,
        },
      },
    },
    async (req, reply) => {
      const b = req.body;
      try {
        const [result] = await pool.execute<ResultSetHeader>(
          `INSERT INTO employees
             (employee_code, first_name, last_name, department, location, email, phone, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            b.employee_code,
            b.first_name,
            b.last_name,
            b.department ?? null,
            b.location ?? null,
            b.email ?? null,
            b.phone ?? null,
            b.status ?? 'ACTIVE',
          ],
        );
        return reply.code(201).send(await findEmployee(result.insertId));
      } catch (err) {
        if (isDuplicate(err)) return reply.code(409).send({ message: 'รหัสพนักงานนี้มีอยู่แล้ว' });
        throw err;
      }
    },
  );

  // แก้ไขข้อมูล (ส่งมาเฉพาะช่องที่ต้องการแก้) / ลาออกให้ตั้ง status เป็น INACTIVE
  app.patch<{ Params: { id: number }; Body: Partial<EmployeeInput> }>(
    '/:id',
    {
      schema: {
        params: idParams,
        body: { type: 'object', properties: bodyProps, additionalProperties: false },
      },
    },
    async (req, reply) => {
      const keys = Object.keys(bodyProps) as (keyof EmployeeInput)[];
      const fields = keys.filter((k) => req.body[k] !== undefined);
      if (fields.length === 0) {
        return reply.code(400).send({ message: 'ไม่มีข้อมูลที่จะแก้ไข' });
      }

      const setSql = fields.map((k) => `${k} = ?`).join(', '); // ชื่อคอลัมน์มาจาก whitelist เท่านั้น
      const values = fields.map((k) => req.body[k] as string | null);

      try {
        await pool.execute(`UPDATE employees SET ${setSql} WHERE id = ?`, [
          ...values,
          req.params.id,
        ]);
      } catch (err) {
        if (isDuplicate(err)) return reply.code(409).send({ message: 'รหัสพนักงานนี้มีอยู่แล้ว' });
        throw err;
      }

      const employee = await findEmployee(req.params.id);
      if (!employee) return reply.code(404).send({ message: 'ไม่พบพนักงาน' });
      return employee;
    },
  );

  // ลบถาวร: เฉพาะพนักงานที่ออกแล้ว (INACTIVE) และไม่เคยมีประวัติการเบิกอุปกรณ์
  // (เก็บประวัติเบิก-คืนไว้เสมอ ไม่ลบตามไปด้วย)
  app.delete<{ Params: { id: number } }>(
    '/:id',
    { schema: { params: idParams } },
    async (req, reply) => {
      const employee = await findEmployee(req.params.id);
      if (!employee) return reply.code(404).send({ message: 'ไม่พบพนักงาน' });
      if (employee.status !== 'INACTIVE') {
        return reply
          .code(409)
          .send({ message: 'ต้องเปลี่ยนสถานะพนักงานเป็นออกแล้วก่อน จึงจะลบออกจากระบบได้' });
      }

      const historyMsg = (n: number) =>
        `พนักงานคนนี้มีประวัติการเบิกอุปกรณ์ ${n} รายการ ไม่สามารถลบได้ (เก็บไว้เป็นประวัติ)`;
      const [history] = await pool.query<RowDataPacket[]>(
        'SELECT COUNT(*) AS n FROM device_assignments WHERE employee_id = ?',
        [req.params.id],
      );
      const n = Number(history[0].n);
      if (n > 0) return reply.code(409).send({ message: historyMsg(n) });

      try {
        await pool.execute('DELETE FROM employees WHERE id = ?', [req.params.id]);
      } catch (err) {
        // มีการเบิกให้พนักงานคนนี้ระหว่างที่ตรวจกับลบ: foreign key กันไว้ให้
        if ((err as { code?: string })?.code === 'ER_ROW_IS_REFERENCED_2') {
          return reply.code(409).send({ message: historyMsg(1) });
        }
        throw err;
      }
      return reply.code(204).send();
    },
  );
};

export default employeesRoutes;