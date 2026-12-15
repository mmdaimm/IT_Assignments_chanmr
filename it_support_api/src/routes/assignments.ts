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
