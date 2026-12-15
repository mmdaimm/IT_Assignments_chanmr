import type { FastifyPluginAsync } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../db';

const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1 } },
} as const;

const bodyProps = {
  device_name: { type: 'string', minLength: 1 },
  // ค่าที่ใช้ได้ตรวจกับตาราง setting_options ใน isKnownDeviceType
  device_type: { type: 'string', minLength: 1, maxLength: 100 },
  brand: { type: ['string', 'null'] },
  model: { type: ['string', 'null'] },
  serial_number: { type: ['string', 'null'] },
  teamview_id: { type: ['string', 'null'] },
  color: { type: ['string', 'null'] },
  cpu: { type: ['string', 'null'] },
  vga: { type: ['string', 'null'] },
  ram: { type: ['string', 'null'] },
  hdd: { type: ['string', 'null']},
  monitor: { type: ['string', 'null'] },
  picture: { type: ['string', 'null'] },
  purchase_date: { type: ['string', 'null'] },
  warranty_expiry: { type: ['string', 'null'] },
  status: { type: 'string', enum: ['AVAILABLE', 'REPAIR', 'RETIRED'] },
  notes: { type: ['string', 'null'] },
} as const;

const UPDATABLE = Object.keys(bodyProps);

const UNKNOWN_TYPE_MSG = 'ไม่พบประเภทอุปกรณ์นี้ในหน้า Setting';

const isKnownDeviceType = async (type: string) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT 1 FROM setting_options WHERE category = 'DEVICE_TYPE' AND value = ?",
    [type],
  );
  return rows.length > 0;
};

const devicesRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async () => {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM devices ORDER BY id DESC',
    );
    return rows;
  });

  app.post<{ Body: Record<string, string | null> }>(
    '/',
    {
      schema: {
        body: {
          type: 'object',
          required: ['device_type'],
          additionalProperties: false,
          properties: bodyProps,
        },
      },
    },
    async (req, reply) => {
      const cols = UPDATABLE.filter((k) => req.body[k] !== undefined);
      const placeholders = cols.map(() => '?').join(', ');
      const values = cols.map((k) => req.body[k]);
      if (!(await isKnownDeviceType(req.body.device_type as string))) {
        return reply.code(400).send({ message: UNKNOWN_TYPE_MSG });
      }
      try {
        const [result] = await pool.execute<ResultSetHeader>(
          `INSERT INTO devices (${cols.join(', ')}) VALUES (${placeholders})`,
          values,
        );
        return reply.code(201).send({ id: result.insertId, ...req.body });
      } catch (err: unknown) {
        if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
          return reply.code(409).send({ message: 'Serial Number ซ้ำในระบบ' });
        }
        throw err;
      }
    },
  );

  app.patch<{ Params: { id: number }; Body: Record<string, string | null> }>(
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
      if (
        typeof req.body.device_type === 'string' &&
        !(await isKnownDeviceType(req.body.device_type))
      ) {
        return reply.code(400).send({ message: UNKNOWN_TYPE_MSG });
      }
      // ทุกคำสั่งใน transaction ต้องรันผ่าน conn ตัวเดียวกัน (ไม่ใช่ pool)
      // ไม่งั้น commit/rollback จะไม่มีผลกับคำสั่งเหล่านั้น
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const [result] = await conn.execute<ResultSetHeader>(
          `UPDATE devices SET ${sets} WHERE id = ?`,
          values,
        );
        if (result.affectedRows === 0) {
          await conn.rollback();
          return reply.code(404).send({ message: 'ไม่พบอุปกรณ์' });
        }
        // หากเปลี่ยนสถานะอุปกรณ์เป็น RETIRED ให้บันทึกคืนอุปกรณ์ที่ค้างอยู่ทันที
        if (req.body.status === 'RETIRED') {
          await conn.execute<ResultSetHeader>(
            `UPDATE device_assignments
             SET returned_at = CURDATE(),
                 note = CONCAT_WS(' | ', note, 'คืนอัตโนมัติเนื่องจากปลดระวางอุปกรณ์')
             WHERE device_id = ? AND returned_at IS NULL`,
            [req.params.id],
          );
        }
        await conn.commit();
        return { id: req.params.id, ...req.body };
      } catch (err: unknown) {
        await conn.rollback();
        if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
          return reply.code(409).send({ message: 'Serial Number ซ้ำในระบบ' });
        }
        throw err;
      } finally {
        conn.release();
      }
    },
  );
};

export default devicesRoutes;