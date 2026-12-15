import { FastifyPluginAsync } from 'fastify';
import { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../db';

const SELECT_SQL = `
  SELECT
    da.id,
    da.device_id,
    da.employee_id,
    DATE_FORMAT(da.assigned_at, '%Y-%m-%d') AS assigned_at,
    DATE_FORMAT(da.returned_at, '%Y-%m-%d') AS returned_at,
    da.note,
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
`;

const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1 } },
} as const;

const datePattern = '^\\d{4}-\\d{2}-\\d{2}$';

const bodyProps = {
  device_id: { type: 'integer', minimum: 1 },
  employee_id: { type: 'integer', minimum: 1 },
  assigned_at: { type: 'string', pattern: datePattern },
  returned_at: {
    anyOf: [{ type: 'string', pattern: datePattern }, { type: 'null' }],
  },
  note: { type: ['string', 'null'] },
} as const;

const UPDATABLE = Object.keys(bodyProps);

const DEVICE_BLOCKED_MSG: Record<string, string> = {
  REPAIR: 'อุปกรณ์นี้อยู่ระหว่างส่งซ่อม ไม่สามารถเบิกได้',
  RETIRED: 'อุปกรณ์นี้ถูกปลดระวางแล้ว ไม่สามารถเบิกได้',
};

// ตรวจซ้ำฝั่ง API โดยไม่พึ่งการกรองของหน้าเว็บ
// (หน้าอาจเปิดค้างไว้กับข้อมูลเก่า หรือมีการเรียก API ตรง)
// คืนข้อความ error หรือ null ถ้าผ่าน ตรวจเฉพาะค่าที่ส่งมา
const checkAssignable = async (
  deviceId: number | undefined,
  employeeId: number | undefined,
): Promise<string | null> => {
  if (deviceId !== undefined) {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT status FROM devices WHERE id = ?',
      [deviceId],
    );
    if (rows.length === 0) return 'ไม่พบอุปกรณ์ที่เลือก';
    const msg = DEVICE_BLOCKED_MSG[rows[0].status];
    if (msg) return msg;
  }
  if (employeeId !== undefined) {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT status FROM employees WHERE id = ?',
      [employeeId],
    );
    if (rows.length === 0) return 'ไม่พบพนักงานที่เลือก';
    if (rows[0].status !== 'ACTIVE') {
      return 'พนักงานคนนี้ลาออกแล้ว ไม่สามารถเบิกอุปกรณ์ได้';
    }
  }
  return null;
};

const assignmentsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async () => {
    const [rows] = await pool.query<RowDataPacket[]>(
      `${SELECT_SQL} ORDER BY da.returned_at IS NOT NULL, da.assigned_at DESC, da.id DESC`,
    );
    return rows;
  });

  app.post<{ Body: Record<string, string | number | null> }>(
    '/',
    {
      schema: {
        body: {
          type: 'object',
          required: ['device_id', 'employee_id', 'assigned_at'],
          additionalProperties: false,
          properties: bodyProps,
        },
      },
    },
    async (req, reply) => {
      const cols = UPDATABLE.filter((k) => req.body[k] !== undefined);
      const placeholders = cols.map(() => '?').join(', ');
      const values = cols.map((k) => req.body[k]);
      const blocked = await checkAssignable(
        req.body.device_id as number,
        req.body.employee_id as number,
      );
      if (blocked) return reply.code(400).send({ message: blocked });
      try {
        const [result] = await pool.execute<ResultSetHeader>(
          `INSERT INTO device_assignments (${cols.join(', ')}) VALUES (${placeholders})`,
          values,
        );
        const [rows] = await pool.query<RowDataPacket[]>(
          `${SELECT_SQL} WHERE da.id = ?`,
          [result.insertId],
        );
        return reply.code(201).send(rows[0]);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === 'ER_DUP_ENTRY') {
          return reply
            .code(409)
            .send({ message: 'อุปกรณ์นี้ถูกเบิกใช้งานอยู่แล้ว' });
        }
        if (code === 'ER_NO_REFERENCED_ROW_2') {
          return reply
            .code(400)
            .send({ message: 'ไม่พบอุปกรณ์หรือพนักงานที่เลือก' });
        }
        throw err;
      }
    },
  );

  app.patch<{
    Params: { id: number };
    Body: Record<string, string | number | null>;
  }>(
    '/:id',
    {
      schema: {
        params: idParams,
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: false,
          properties: bodyProps,
        },
      },
    },
    async (req, reply) => {
      const cols = UPDATABLE.filter((k) => req.body[k] !== undefined);
      const sets = cols.map((k) => `${k} = ?`).join(', ');
      const values = [...cols.map((k) => req.body[k]), req.params.id];
      // ตรวจเฉพาะตอนเปลี่ยนอุปกรณ์หรือพนักงาน ส่วนการบันทึกคืน (returned_at) ต้องทำได้เสมอ
      // แม้พนักงานจะลาออกหรืออุปกรณ์ส่งซ่อมไปแล้ว
      const blocked = await checkAssignable(
        req.body.device_id as number | undefined,
        req.body.employee_id as number | undefined,
      );
      if (blocked) return reply.code(400).send({ message: blocked });
      try {
        const [result] = await pool.execute<ResultSetHeader>(
          `UPDATE device_assignments SET ${sets} WHERE id = ?`,
          values,
        );
        if (result.affectedRows === 0) {
          return reply.code(404).send({ message: 'ไม่พบรายการเบิก-จ่าย' });
        }
        const [rows] = await pool.query<RowDataPacket[]>(
          `${SELECT_SQL} WHERE da.id = ?`,
          [req.params.id],
        );
        return rows[0];
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === 'ER_DUP_ENTRY') {
          return reply
            .code(409)
            .send({ message: 'อุปกรณ์นี้ถูกเบิกใช้งานอยู่แล้ว' });
        }
        if (code === 'ER_NO_REFERENCED_ROW_2') {
          return reply
            .code(400)
            .send({ message: 'ไม่พบอุปกรณ์หรือพนักงานที่เลือก' });
        }
        throw err;
      }
    },
  );
};

export default assignmentsRoutes;
