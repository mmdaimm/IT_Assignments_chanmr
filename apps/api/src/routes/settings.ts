import type { FastifyPluginAsync } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../db';
import { MANAGER_DEPARTMENT } from '../lib/auth';
import { DB_ERR, badRequest, conflict, notFound, rethrowDbError } from '../lib/http';
import { createBody, idParams, patchBody } from '../lib/schema';
import { count, withTransaction } from '../lib/sql';
import { singleLine } from '../lib/text';
import { notifyLocationClosed } from '../lib/notify';
import { PAIRED_SQL } from '../lib/request-sql';

// แต่ละหมวดตัวเลือกเก็บเป็นข้อความในคอลัมน์ไหน
// ชื่อ table/column/scope ใน SQL มาจาก map นี้เท่านั้น ไม่รับจาก client
// scope = เงื่อนไขเพิ่ม (เช่น SOFTWARE นับ/เปลี่ยนชื่อเฉพาะอุปกรณ์ประเภทที่ติ๊ก "เป็นซอฟต์แวร์" ไม่แตะชื่ออุปกรณ์อื่น)
export const CATEGORIES: Record<
  | 'DEVICE_TYPE'
  | 'DEPARTMENT'
  | 'LOCATION'
  | 'CPU'
  | 'RAM'
  | 'HDD'
  | 'VGA'
  | 'MONITOR'
  | 'SOFTWARE',
  { table: string; column: string; scope?: string }
> = {
  DEVICE_TYPE: { table: 'devices', column: 'device_type' },
  DEPARTMENT: { table: 'employees', column: 'department' },
  LOCATION: { table: 'employees', column: 'location' },
  CPU: { table: 'devices', column: 'cpu' },
  RAM: { table: 'devices', column: 'ram' },
  HDD: { table: 'devices', column: 'hdd' },
  VGA: { table: 'devices', column: 'vga' },
  MONITOR: { table: 'devices', column: 'monitor' },
  // ชื่อโปรแกรม = ชื่ออุปกรณ์ของอุปกรณ์ประเภทซอฟต์แวร์ (ประเภทที่ติ๊ก is_software)
  SOFTWARE: {
    table: 'devices',
    column: 'device_name',
    scope:
      "device_type IN (SELECT value FROM setting_options WHERE category = 'DEVICE_TYPE' AND is_software)",
  },
};

const andScope = (category: Category) => {
  const { scope } = CATEGORIES[category];
  return scope ? ` AND ${scope}` : '';
};

/**
 * เงื่อนไขเพิ่มเฉพาะตอนนับการใช้งาน (ไม่ใช้ตอนเปลี่ยนชื่อ)
 * แผนก: นับเฉพาะคนที่ยังทำงานอยู่ คนที่ลาออกแล้วคงชื่อแผนกเดิมไว้เป็นประวัติ ไม่กันการลบแผนก
 */
const USAGE_SCOPE: Partial<Record<Category, string>> = {
  DEPARTMENT: "status = 'ACTIVE'",
};
const andUsageScope = (category: Category) =>
  andScope(category) + (USAGE_SCOPE[category] ? ` AND ${USAGE_SCOPE[category]}` : '');

type Category = keyof typeof CATEGORIES;

/**
 * กลุ่มสเปค: แยกตัวเลือก CPU/RAM/HDD/VGA/จอ ของคอมกับมือถือออกจากกัน
 * ประเภทอุปกรณ์ = ใช้สเปคกลุ่มไหน (null = ไม่มีช่องสเปค) · ตัวเลือกสเปค = ใช้กับกลุ่มไหน (null = ทุกกลุ่ม)
 */
const SPEC_GROUPS = ['COMPUTER', 'MOBILE'] as const;
type SpecGroup = (typeof SPEC_GROUPS)[number];
const SPEC_CATEGORIES: readonly Category[] = ['CPU', 'RAM', 'HDD', 'VGA', 'MONITOR'];
const specGroupSchema = { type: ['string', 'null'], enum: [...SPEC_GROUPS, null] } as const;

/** หมวดอื่นไม่มีกลุ่มสเปค · ประเภทอุปกรณ์ที่ส่งแค่ has_specs (แบบเดิม) = กลุ่มคอมพิวเตอร์ */
const resolveSpecGroup = (
  category: Category,
  body: { spec_group?: SpecGroup | null; has_specs?: boolean },
  current: SpecGroup | null,
): SpecGroup | null => {
  if (category !== 'DEVICE_TYPE' && !SPEC_CATEGORIES.includes(category)) return null;
  if (body.spec_group !== undefined) return body.spec_group;
  if (category === 'DEVICE_TYPE' && body.has_specs !== undefined) {
    return body.has_specs ? (current ?? 'COMPUTER') : null;
  }
  return current;
};

type OptionRow = RowDataPacket & {
  id: number;
  category: Category;
  value: string;
  has_specs: number;
  spec_group: SpecGroup | null;
  is_software: number;
  is_active: number;
};

const valueSchema = { type: 'string', minLength: 1, maxLength: 100 } as const;

const DB_MESSAGES = { [DB_ERR.DUPLICATE]: 'มีตัวเลือกนี้อยู่แล้ว' };

// collation ของ DB ไม่สนตัวพิมพ์เล็ก-ใหญ่ จึงเทียบ key แบบตัวพิมพ์เล็ก
// แผนก IT คือแผนกที่มีสิทธิ์จัดการระบบ (lib/auth) ถ้าเปลี่ยนชื่อ/ลบ ทุกคนจะเสียสิทธิ์ทันทีและแก้กลับจากหน้าเว็บไม่ได้
const isManagerDepartment = (o: { category: string; value: string }) =>
  o.category === 'DEPARTMENT' && o.value.trim().toUpperCase() === MANAGER_DEPARTMENT;
const MANAGER_LOCK_MSG = `แผนก "${MANAGER_DEPARTMENT}" เป็นแผนกที่มีสิทธิ์จัดการระบบ เปลี่ยนชื่อหรือลบไม่ได้`;

const usageKey = (category: string, value: string) => `${category}\u0000${value.toLowerCase()}`;

/** อุปกรณ์ที่ยังอยู่ที่ไซต์ (จับคู่กับไซต์และยังไม่รับคืน) */
const SITE_DEVICES_SQL =
  'SELECT site_location AS value, COUNT(*) AS n FROM device_assignments WHERE site_location IS NOT NULL AND returned_at IS NULL';
const countSiteDevices = (value: string) =>
  count(`SELECT COUNT(*) AS n FROM device_assignments WHERE site_location = ? AND returned_at IS NULL`, [value]);

/**
 * ใบขอที่ยังไม่จบ: รอดำเนินการ หรืออนุมัติแล้วแต่ยังจับคู่ไม่ครบทุกเครื่อง
 * ใช้กับประเภทอุปกรณ์: นับเป็นการใช้งาน (ลบประเภทไม่ได้) และเปลี่ยนชื่อตาม (ใบที่จบแล้วคงชื่อเดิมเป็นประวัติ)
 */
const OPEN_REQUEST_SQL = `(status = 'PENDING'
  OR (status = 'APPROVED' AND request_type IN ('WITHDRAW', 'BORROW') AND NOT ${PAIRED_SQL}))`;
const countOpenRequests = (deviceType: string) =>
  count(`SELECT COUNT(*) AS n FROM device_requests WHERE device_type = ? AND ${OPEN_REQUEST_SQL}`, [deviceType]);

/** จำนวนข้อมูลที่ใช้ค่านี้ (สถานที่: พนักงาน + อุปกรณ์ที่ยังอยู่ที่ไซต์ ลบไม่ได้จนกว่าจะรับคืนหมด) */
const countUsage = async (category: Category, value: string) => {
  const { table, column } = CATEGORIES[category];
  const n = await count(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?${andUsageScope(category)}`, [value]);
  if (category === 'LOCATION') return n + (await countSiteDevices(value));
  if (category === 'DEVICE_TYPE') return n + (await countOpenRequests(value));
  return n;
};

// ตัดช่องว่างหัวท้าย ถ้าเหลือแต่ช่องว่างถือว่าไม่ได้กรอก
const cleanValue = (value: string) => {
  const v = singleLine(value);
  if (!v) throw badRequest('กรุณากรอกชื่อตัวเลือก');
  return v;
};

const toOption = async (o: {
  id: number;
  category: Category;
  value: string;
  has_specs: boolean | number;
  spec_group: SpecGroup | null;
  is_software: boolean | number;
  is_active: boolean | number;
}) => ({
  id: o.id,
  category: o.category,
  value: o.value,
  has_specs: Boolean(o.has_specs),
  spec_group: o.spec_group,
  is_software: Boolean(o.is_software),
  is_active: Boolean(o.is_active),
  usage_count: await countUsage(o.category, o.value),
  site_devices: o.category === 'LOCATION' ? await countSiteDevices(o.value) : 0,
});

const settingsRoutes: FastifyPluginAsync = async (app) => {
  // ตัวเลือกทั้งหมด พร้อมจำนวนข้อมูลที่ใช้ค่านั้นอยู่ (usage_count)
  app.get('/', async () => {
    const [options] = await pool.query<OptionRow[]>(
      'SELECT id, category, value, has_specs, spec_group, is_software, is_active FROM setting_options ORDER BY category, value',
    );

    // นับทีละหมวดด้วย GROUP BY แทนการนับทีละตัวเลือก
    const usage = new Map<string, number>();
    await Promise.all(
      (Object.keys(CATEGORIES) as Category[]).map(async (category) => {
        const { table, column } = CATEGORIES[category];
        const [rows] = await pool.query<RowDataPacket[]>(
          `SELECT ${column} AS value, COUNT(*) AS n FROM ${table}
           WHERE ${column} IS NOT NULL${andUsageScope(category)} GROUP BY ${column}`,
        );
        for (const r of rows) usage.set(usageKey(category, r.value), Number(r.n));
      }),
    );
    // ประเภทอุปกรณ์: ใบขอที่ยังไม่จบนับเป็นการใช้งานด้วย
    const [openTypes] = await pool.query<RowDataPacket[]>(
      `SELECT device_type AS value, COUNT(*) AS n FROM device_requests WHERE ${OPEN_REQUEST_SQL} GROUP BY device_type`,
    );
    for (const r of openTypes) {
      const key = usageKey('DEVICE_TYPE', r.value);
      usage.set(key, (usage.get(key) ?? 0) + Number(r.n));
    }
    const siteDevices = new Map<string, number>();
    const [sites] = await pool.query<RowDataPacket[]>(`${SITE_DEVICES_SQL} GROUP BY site_location`);
    for (const r of sites) siteDevices.set(usageKey('LOCATION', r.value), Number(r.n));

    return options.map((o) => ({
      id: o.id,
      category: o.category,
      value: o.value,
      has_specs: Boolean(o.has_specs),
      spec_group: o.spec_group,
      is_software: Boolean(o.is_software),
      is_active: Boolean(o.is_active),
      usage_count:
        (usage.get(usageKey(o.category, o.value)) ?? 0) + (siteDevices.get(usageKey(o.category, o.value)) ?? 0),
      // สถานที่: อุปกรณ์ที่ยังอยู่ที่ไซต์ (ปิดโครงการแล้วยังเหลือ = ต้องรับคืน)
      site_devices: siteDevices.get(usageKey(o.category, o.value)) ?? 0,
    }));
  });

  app.post<{
    Body: { category: Category; value: string; has_specs?: boolean; spec_group?: SpecGroup | null; is_software?: boolean };
  }>(
    '/',
    {
      schema: {
        body: createBody(
          {
            category: { type: 'string', enum: Object.keys(CATEGORIES) },
            value: valueSchema,
            has_specs: { type: 'boolean' },
            spec_group: specGroupSchema,
            is_software: { type: 'boolean' },
          },
          ['category', 'value'],
        ),
      },
    },
    async (req, reply) => {
      const value = cleanValue(req.body.value);
      const specGroup = resolveSpecGroup(req.body.category, req.body, null);
      // has_specs = ประเภทนี้มีช่องสเปค (ตามกลุ่มสเปค) เก็บคู่กันไว้ให้โค้ดเดิมใช้ต่อได้
      const hasSpecs = req.body.category === 'DEVICE_TYPE' && specGroup !== null;
      const isSoftware = req.body.is_software ?? false;
      const [result] = await pool
        .execute<ResultSetHeader>(
          'INSERT INTO setting_options (category, value, has_specs, spec_group, is_software) VALUES (?, ?, ?, ?, ?)',
          [req.body.category, value, hasSpecs, specGroup, isSoftware],
        )
        .catch((err) => rethrowDbError(err, DB_MESSAGES));
      return reply.code(201).send(
        await toOption({
          id: result.insertId,
          category: req.body.category,
          value,
          has_specs: hasSpecs,
          spec_group: specGroup,
          is_software: isSoftware,
          is_active: true,
        }),
      );
    },
  );

  // เปลี่ยนชื่อ: เปลี่ยนค่าในข้อมูลอุปกรณ์/พนักงานที่ใช้ชื่อเดิมไปพร้อมกันใน transaction เดียว
  app.patch<{
    Params: { id: number };
    Body: {
      value?: string;
      has_specs?: boolean;
      spec_group?: SpecGroup | null;
      is_software?: boolean;
      is_active?: boolean;
    };
  }>(
    '/:id',
    {
      schema: {
        params: idParams,
        body: patchBody({
          value: valueSchema,
          has_specs: { type: 'boolean' },
          spec_group: specGroupSchema,
          is_software: { type: 'boolean' },
          // ปิดใช้งาน = ไม่แสดงใน dropdown แต่ข้อมูลเดิมที่ใช้ค่านี้ยังอยู่ (ใช้กับสถานที่ที่โครงการเสร็จแล้ว)
          is_active: { type: 'boolean' },
        }),
      },
    },
    async (req) => {
      const newValue = req.body.value === undefined ? undefined : cleanValue(req.body.value);

      const updated = await withTransaction(async (conn) => {
        const [rows] = await conn.query<OptionRow[]>(
          'SELECT id, category, value, has_specs, spec_group, is_software, is_active FROM setting_options WHERE id = ? FOR UPDATE',
          [req.params.id],
        );
        const current = rows[0];
        if (!current) throw notFound('ไม่พบตัวเลือก');

        const value = newValue ?? current.value;
        if (isManagerDepartment(current) && value.toUpperCase() !== MANAGER_DEPARTMENT) {
          throw conflict(MANAGER_LOCK_MSG);
        }
        const specGroup = resolveSpecGroup(current.category, req.body, current.spec_group);
        const hasSpecs = current.category === 'DEVICE_TYPE' && specGroup !== null;
        const isSoftware = req.body.is_software ?? Boolean(current.is_software);
        // แผนก IT ต้องเลือกได้เสมอ ปิดใช้งานไม่ได้
        const isActive = isManagerDepartment(current) ? true : (req.body.is_active ?? Boolean(current.is_active));
        await conn.execute(
          'UPDATE setting_options SET value = ?, has_specs = ?, spec_group = ?, is_software = ?, is_active = ? WHERE id = ?',
          [value, hasSpecs, specGroup, isSoftware, isActive, current.id],
        );
        // เปลี่ยนทุกค่าที่ตรงกับชื่อเดิม แม้ต่างกันแค่ตัวพิมพ์เล็ก-ใหญ่ (ตาม collation)
        if (value !== current.value) {
          const { table, column } = CATEGORIES[current.category];
          await conn.execute(
            `UPDATE ${table} SET ${column} = ? WHERE ${column} = ?${andScope(current.category)}`,
            [value, current.value],
          );
          // ประเภทอุปกรณ์: ใบขอที่ยังไม่จบเปลี่ยนตาม (ใบที่จบแล้วคงชื่อเดิมไว้เป็นประวัติ)
          if (current.category === 'DEVICE_TYPE') {
            await conn.execute(`UPDATE device_requests SET device_type = ? WHERE device_type = ? AND ${OPEN_REQUEST_SQL}`, [
              value,
              current.value,
            ]);
          }
          // สถานที่: ชื่อไซต์ในการจับคู่กับไซต์ (รวมประวัติที่รับคืนแล้ว) เปลี่ยนตาม
          if (current.category === 'LOCATION') {
            await conn.execute('UPDATE device_assignments SET site_location = ? WHERE site_location = ?', [
              value,
              current.value,
            ]);
          }
        }
        return {
          id: current.id,
          category: current.category,
          value,
          has_specs: hasSpecs,
          spec_group: specGroup,
          is_software: isSoftware,
          is_active: isActive,
          // สถานที่เพิ่งถูกปิดโครงการ (เปิดอยู่ → ปิด) = แจ้งพนักงานที่ยังอยู่สถานที่นั้น
          closedNow: current.category === 'LOCATION' && Boolean(current.is_active) && !isActive,
        };
      }).catch((err) => rethrowDbError(err, DB_MESSAGES));

      if (updated.closedNow) await notifyLocationClosed(updated.value);
      return toOption(updated);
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
      if (!option) throw notFound('ไม่พบตัวเลือก');
      if (isManagerDepartment(option)) throw conflict(MANAGER_LOCK_MSG);

      const used = await countUsage(option.category, option.value);
      if (used > 0) {
        throw conflict(
          `ยังมีข้อมูล ${used} รายการใช้ "${option.value}" อยู่ ไม่สามารถลบได้ (เปลี่ยนชื่อแทนได้)`,
        );
      }
      await pool.execute('DELETE FROM setting_options WHERE id = ?', [option.id]);
      return reply.code(204).send();
    },
  );
};

export default settingsRoutes;
