import type { FastifyPluginAsync } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../db';

// แต่ละหมวดตัวเลือกเก็บเป็นข้อความในคอลัมน์ไหน
// ชื่อ table/column ใน SQL มาจาก map นี้เท่านั้น ไม่รับจาก client
export const CATEGORIES = {
  DEVICE_TYPE: { table: 'devices', column: 'device_type' },
  DEPARTMENT: { table: 'employees', column: 'department' },
  LOCATION: { table: 'employees', column: 'location' },
  CPU: { table: 'devices', column: 'cpu' },
  RAM: { table: 'devices', column: 'ram' },
  HDD: { table: 'devices', column: 'hdd' },
  VGA: { table: 'devices', column: 'vga' },
  MONITOR: { table: 'devices', column: 'monitor' },
} as const;

type Category = keyof typeof CATEGORIES;

type OptionRow = RowDataPacket & {
  id: number;
  category: Category;
  value: string;
  has_specs: number;
};

const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1 } },
} as const;

const valueSchema = { type: 'string', minLength: 1, maxLength: 100 } as const;

const isDuplicate = (err: unknown) => (err as { code?: string })?.code === 'ER_DUP_ENTRY';

// collation ของ DB ไม่สนตัวพิมพ์เล็ก-ใหญ่ จึงเทียบ key แบบตัวพิมพ์เล็ก
const usageKey = (category: string, value: string) => `${category}\u0000${value.toLowerCase()}`;

const countUsage = async (category: Category, value: string) => {
  const { table, column } = CATEGORIES[category];
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`,
    [value],
  );
  return Number(rows[0].n);
};

const settingsRoutes: FastifyPluginAsync = async (app) => {
  // ตัวเลือกทั้งหมด พร้อมจำนวนข้อมูลที่ใช้ค่านั้นอยู่ (usage_count)
  app.get('/', async () => {
    const [options] = await pool.query<OptionRow[]>(
      'SELECT id, category, value, has_specs FROM setting_options ORDER BY category, value',
    );

    const usage = new Map<string, number>();
    await Promise.all(
      (Object.keys(CATEGORIES) as Category[]).map(async (category) => {
        const { table, column } = CATEGORIES[category];
        const [rows] = await pool.query<RowDataPacket[]>(
          `SELECT ${column} AS value, COUNT(*) AS n FROM ${table}
           WHERE ${column} IS NOT NULL GROUP BY ${column}`,
        );
        for (const r of rows) usage.set(usageKey(category, r.value), Number(r.n));
      }),
    );

    return options.map((o) => ({
      id: o.id,
      category: o.category,
      value: o.value,
      has_specs: Boolean(o.has_specs),
      usage_count: usage.get(usageKey(o.category, o.value)) ?? 0,
    }));
  });

  app.post<{ Body: { category: Category; value: string; has_specs?: boolean } }>(
    '/',
    {
      schema: {
        body: {
          type: 'object',
          required: ['category', 'value'],
          additionalProperties: false,
          properties: {
            category: { type: 'string', enum: Object.keys(CATEGORIES) },
            value: valueSchema,
            has_specs: { type: 'boolean' },
          },
        },
      },
    },
    async (req, reply) => {
      const value = req.body.value.trim();
      if (!value) return reply.code(400).send({ message: 'กรุณากรอกชื่อตัวเลือก' });
      try {
        const [result] = await pool.execute<ResultSetHeader>(
          'INSERT INTO setting_options (category, value, has_specs) VALUES (?, ?, ?)',
          [req.body.category, value, req.body.has_specs ?? false],
        );
        return reply.code(201).send({
          id: result.insertId,
          category: req.body.category,
          value,
          has_specs: req.body.has_specs ?? false,
          usage_count: await countUsage(req.body.category, value),
        });
      } catch (err) {
        if (isDuplicate(err)) return reply.code(409).send({ message: 'มีตัวเลือกนี้อยู่แล้ว' });
        throw err;
      }
    },
  );

  // เปลี่ยนชื่อ: เปลี่ยนค่าในข้อมูลอุปกรณ์/พนักงานที่ใช้ชื่อเดิมไปพร้อมกันใน transaction เดียว
  app.patch<{ Params: { id: number }; Body: { value?: string; has_specs?: boolean } }>(
    '/:id',
    {
      schema: {
        params: idParams,
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: false,
          properties: { value: valueSchema, has_specs: { type: 'boolean' } },
        },
      },
    },
    async (req, reply) => {
      const newValue = req.body.value?.trim();
      if (req.body.value !== undefined && !newValue) {
        return reply.code(400).send({ message: 'กรุณากรอกชื่อตัวเลือก' });
      }

      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const [rows] = await conn.query<OptionRow[]>(
          'SELECT id, category, value, has_specs FROM setting_options WHERE id = ? FOR UPDATE',
          [req.params.id],
        );
        const current = rows[0];
        if (!current) {
          await conn.rollback();
          return reply.code(404).send({ message: 'ไม่พบตัวเลือก' });
        }

        const value = newValue ?? current.value;
        const hasSpecs = req.body.has_specs ?? Boolean(current.has_specs);
        await conn.execute(
          'UPDATE setting_options SET value = ?, has_specs = ? WHERE id = ?',
          [value, hasSpecs, current.id],
        );
        // เปลี่ยนทุกค่าที่ตรงกับชื่อเดิม แม้ต่างกันแค่ตัวพิมพ์เล็ก-ใหญ่ (ตาม collation)
        if (value !== current.value) {
          const { table, column } = CATEGORIES[current.category];
          await conn.execute(`UPDATE ${table} SET ${column} = ? WHERE ${column} = ?`, [
            value,
            current.value,
          ]);
        }
        await conn.commit();

        return {
          id: current.id,
          category: current.category,
          value,
          has_specs: hasSpecs,
          usage_count: await countUsage(current.category, value),
        };
      } catch (err) {
        await conn.rollback();
        if (isDuplicate(err)) return reply.code(409).send({ message: 'มีตัวเลือกนี้อยู่แล้ว' });
        throw err;
      } finally {
        conn.release();
      }
    },
  );

  // ลบได้เฉพาะตัวเลือกที่ไม่มีข้อมูลใช้อยู่ ป้องกันข้อมูลเดิมอ้างถึงค่าที่ไม่มีในรายการ
  app.delete<{ Params: { id: number } }>(
    '/:id',
    { schema: { params: idParams } },
    async (req, reply) => {
      const [rows] = await pool.query<OptionRow[]>(
        'SELECT id, category, value FROM setting_options WHERE id = ?',
        [req.params.id],
      );
      const option = rows[0];
      if (!option) return reply.code(404).send({ message: 'ไม่พบตัวเลือก' });

      const used = await countUsage(option.category, option.value);
      if (used > 0) {
        return reply.code(409).send({
          message: `ยังมีข้อมูล ${used} รายการใช้ "${option.value}" อยู่ ไม่สามารถลบได้ (เปลี่ยนชื่อแทนได้)`,
        });
      }
      await pool.execute('DELETE FROM setting_options WHERE id = ?', [option.id]);
      return reply.code(204).send();
    },
  );
};

export default settingsRoutes;
