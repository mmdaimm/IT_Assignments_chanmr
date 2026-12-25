import type { FastifyPluginAsync } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import fs from 'fs/promises';
import path from 'path';
import { pool } from '../db';
import { canManage } from '../lib/auth';
import { decryptRow } from '../lib/crypto';
import { SPEC_COLUMNS, hasSpecsSql, hideDeviceInternal } from '../lib/device-privacy';
import { DB_ERR, HttpError, badRequest, conflict, notFound, rethrowDbError } from '../lib/http';
import {
  ASSET_CODE_PATTERN,
  isAssetCodeDuplicate,
  nextAssetCode,
  withAssetCodeLock,
  rememberAssetCode,
} from '../lib/asset-code';
import { importRoute, importRows } from '../lib/import';
import {
  createBody,
  idParams,
  nullableDate,
  nullableText,
  patchBody,
  text,
} from '../lib/schema';
import { REQUEST_DEVICE_SQL, devicePairedSql } from '../lib/request-sql';
import { count, insertRow, updateRow, withTransaction } from '../lib/sql';
import { cleanBody, stripText } from '../lib/text';
import { stripImageMetadata } from '../lib/image-meta';
import {
  DEVICE_UPLOAD_DIR,
  IMAGE_EXT,
  looksLikeImage,
  removeUpload,
} from '../lib/uploads';

// ใช้เป็น schema ตรวจ input และเป็น whitelist ชื่อคอลัมน์ที่อนุญาตให้บันทึก
// ความยาวตรงกับคอลัมน์ในตาราง devices
const bodyProps = {
  // ไม่ส่ง/ว่างตอนเพิ่ม = สร้างให้ (lib/asset-code.ts)
  asset_code: nullableText(30),
  device_name: text(100),
  // ค่าที่ใช้ได้ตรวจกับตาราง setting_options ใน assertKnownDeviceType
  device_type: text(100),
  brand: nullableText(100),
  model: nullableText(100),
  serial_number: nullableText(100),
  teamview_id: nullableText(50),
  color: nullableText(50),
  cpu: nullableText(100),
  vga: nullableText(100),
  ram: nullableText(100),
  hdd: nullableText(100),
  monitor: nullableText(100),
  purchase_date: nullableDate,
  warranty_expiry: nullableDate,
  status: { type: 'string', enum: ['AVAILABLE', 'REPAIR', 'RETIRED'] },
  notes: nullableText(),
} as const;

const COLUMNS = Object.keys(bodyProps);

/** ช่องที่เว้นว่างไม่ได้ (ชื่อที่แสดงใน error) */
const REQUIRED = { device_name: 'ชื่ออุปกรณ์', device_type: 'ประเภทอุปกรณ์' };

const DB_MESSAGES = { [DB_ERR.DUPLICATE]: 'Serial Number ซ้ำในระบบ' };

/** แปลง error ซ้ำของ MySQL: รหัสทรัพย์สิน หรือ Serial */
const rethrowDeviceDbError = (err: unknown): never => {
  if (isAssetCodeDuplicate(err)) throw conflict('รหัสทรัพย์สินนี้มีอยู่แล้ว');
  return rethrowDbError(err, DB_MESSAGES);
};

const ASSET_CODE = new RegExp(ASSET_CODE_PATTERN);

/** รหัสทรัพย์สินที่กรอกเอง: อยู่ใน URL ของ QR จึงรับเฉพาะตัวอักษรอังกฤษ ตัวเลข . _ - */
const assertAssetCode = (code: string | null | undefined) => {
  if (code && !ASSET_CODE.test(code)) {
    throw badRequest('รหัสทรัพย์สินใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข และ . _ - (ไม่เกิน 30 ตัว ไม่มีช่องว่าง)');
  }
};

/** เพิ่มเครื่อง: ไม่มีรหัสทรัพย์สิน = สร้างให้ (เรียกภายใน withAssetCodeLock) */
const insertDevice = async (conn: PoolConnection, body: DeviceBody) => {
  assertAssetCode(body.asset_code);
  const code = body.asset_code || (await nextAssetCode(conn, body.device_type ?? ''));
  return insertRow('devices', { ...body, asset_code: code }, COLUMNS, conn);
};

// ชื่อช่องรูป (เช่น devicePhoto1) ใช้เป็นส่วนหนึ่งของชื่อไฟล์ จึงรับเฉพาะตัวอักษร/ตัวเลข/_/-
const SLOT_PATTERN = /^[A-Za-z0-9_-]{1,50}$/;

type DeviceBody = Record<string, string | null>;

/** อุปกรณ์ + in_use = ยังจับคู่อยู่กับพนักงานหรือไซต์งาน (หน้ารายชื่ออุปกรณ์แยก "ว่าง" กับ "จับคู่อยู่") */
const DEVICE_SELECT = `
  SELECT d.*, EXISTS (SELECT 1 FROM device_assignments a
                       WHERE a.device_id = d.id AND a.returned_at IS NULL) AS in_use
    FROM devices d`;
const withInUse = (row: RowDataPacket) =>
  ({ ...decryptRow('devices', row), in_use: Boolean(row.in_use) }) as RowDataPacket;

const findDevice = async (id: number) => {
  const [rows] = await pool.query<RowDataPacket[]>(`${DEVICE_SELECT} WHERE d.id = ?`, [id]);
  return rows[0] && withInUse(rows[0]);
};

/**
 * ประเภทอุปกรณ์ต้องมีในหน้า Setting และยังเปิดใช้งาน
 * current = ประเภทเดิมของเครื่องที่แก้ (ค่าเดิมที่ไม่ได้เปลี่ยน ผ่านเสมอ แก้ช่องอื่นได้แม้ประเภทถูกปิดไปแล้ว)
 */
export const assertKnownDeviceType = async (type: unknown, current?: string | null) => {
  if (typeof type !== 'string') return;
  if (current != null && type.toLowerCase() === current.toLowerCase()) return;
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT is_active FROM setting_options WHERE category = 'DEVICE_TYPE' AND value = ?",
    [type],
  );
  if (!rows[0]) throw badRequest('ไม่พบประเภทอุปกรณ์นี้ในหน้า Setting');
  if (!rows[0].is_active) throw badRequest(`ประเภทอุปกรณ์ "${type}" ปิดใช้งานแล้ว`);
};

/**
 * ปลดระวางเครื่องที่อยู่ในใบเบิก/ยืมที่อนุมัติแล้วรอจับคู่ไม่ได้ ไม่งั้นใบนั้นจับคู่ไม่ได้และค้างตลอดไป
 * (เครื่องที่ปลดระวางอยู่แล้ว แก้ข้อมูลช่องอื่นได้ตามปกติ) ล็อกแถวอุปกรณ์กันอนุมัติใบพร้อมกัน
 */
const assertNotAwaitingPairing = async (conn: PoolConnection, deviceId: number) => {
  const [devices] = await conn.query<RowDataPacket[]>(
    'SELECT status FROM devices WHERE id = ? FOR UPDATE',
    [deviceId],
  );
  if (!devices[0] || devices[0].status === 'RETIRED') return;
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT device_requests.request_no
       FROM ${REQUEST_DEVICE_SQL} x JOIN device_requests ON device_requests.id = x.request_id
      WHERE device_requests.status = 'APPROVED' AND NOT ${devicePairedSql('x.device_id')}
      ORDER BY device_requests.id`,
    [deviceId, deviceId],
  );
  if (rows.length > 0) {
    throw conflict(
      `อุปกรณ์นี้อยู่ในใบที่อนุมัติแล้วรอจับคู่ (${rows.map((r) => r.request_no).join(', ')}) กรุณายกเลิกใบนั้นที่หน้าจัดการใบขออุปกรณ์ก่อนปลดระวาง`,
    );
  }
};

/** เครื่องที่ยังมีคนถือ/อยู่ที่ไซต์ ปลดระวางไม่ได้ ต้องบันทึกคืนที่หน้าหลักก่อน (ล็อกแถวกันจับคู่พร้อมกัน) */
async function assertNotHeld(conn: PoolConnection, deviceId: number) {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT a.site_location, e.employee_code, e.first_name, e.last_name
       FROM device_assignments a LEFT JOIN employees e ON e.id = a.employee_id
      WHERE a.device_id = ? AND a.returned_at IS NULL LIMIT 1 FOR UPDATE`,
    [deviceId],
  );
  const h = rows[0];
  if (h?.site_location) {
    throw conflict(
      `เครื่องนี้ยังอยู่ที่ไซต์ ${h.site_location} กรุณารับคืนจากไซต์ที่หน้าหลักก่อนปลดระวาง`,
    );
  }
  if (h) {
    throw conflict(
      `เครื่องนี้ยังอยู่กับ ${h.first_name} ${h.last_name} (${h.employee_code}) กรุณาบันทึกคืนอุปกรณ์ที่หน้าหลักก่อนปลดระวาง`,
    );
  }
}

const devicesRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async (req) => {
    const [rows] = await pool.query<RowDataPacket[]>(`${DEVICE_SELECT} ORDER BY d.id DESC`);
    return rows.map((row) => hideDeviceInternal(withInUse(row), req.user));
  });

  app.post<{ Body: DeviceBody }>(
    '/',
    { schema: { body: createBody(bodyProps, ['device_type']) } },
    async (req, reply) => {
      const body = cleanBody(req.body, REQUIRED);
      await assertKnownDeviceType(body.device_type);
      const id = await withAssetCodeLock((conn) => insertDevice(conn, body)).catch(
        rethrowDeviceDbError,
      );
      return reply.code(201).send(await findDevice(id));
    },
  );

  // หน้าสแกน QR (/d/รหัส): ข้อมูลตามสิทธิ์ของคนสแกน
  // IT เห็นทั้งหมดและคนที่ถือ / คนถือเห็นเครื่องของตัวเอง / คนอื่นเห็นเท่าที่หน้ารายชื่ออุปกรณ์แสดง
  app.get<{ Params: { code: string } }>(
    '/by-code/:code',
    {
      schema: {
        params: {
          type: 'object',
          required: ['code'],
          properties: { code: { type: 'string', pattern: ASSET_CODE_PATTERN } },
        },
      },
    },
    async (req) => {
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT * FROM devices WHERE asset_code = ?',
        [req.params.code],
      );
      if (!rows[0]) throw notFound('ไม่พบอุปกรณ์รหัสนี้');
      const device = decryptRow('devices', rows[0]);
      // ประเภทที่ไม่มีช่องสเปค: ไม่แสดง CPU/RAM/HDD/VGA ที่ค้างจากประเภทเดิม (ยังเก็บไว้ใน DB)
      const [spec] = await pool.query<RowDataPacket[]>(
        `SELECT ${hasSpecsSql('d')} AS has_specs FROM devices d WHERE d.id = ?`,
        [device.id],
      );
      if (!spec[0]?.has_specs) for (const col of SPEC_COLUMNS) device[col] = null;
      const [held] = await pool.query<RowDataPacket[]>(
        `SELECT a.employee_id, a.site_location, a.site_spot,
                DATE_FORMAT(a.assigned_at, '%Y-%m-%d') AS assigned_at,
                DATE_FORMAT(a.due_date, '%Y-%m-%d') AS due_date,
                e.employee_code, e.first_name, e.last_name, e.department
         FROM device_assignments a LEFT JOIN employees e ON e.id = a.employee_id
         WHERE a.device_id = ? AND a.returned_at IS NULL`,
        [device.id],
      );
      // อยู่ที่ไซต์งาน: ทุกคนเห็นว่าอยู่ไซต์ไหน จุดไหน (ไม่มีข้อมูลส่วนตัว)
      const atSite = held[0]?.site_location ? held[0] : null;
      const site = atSite
        ? { location: atSite.site_location, spot: atSite.site_spot, assigned_at: atSite.assigned_at }
        : null;
      const holder = atSite ? undefined : held[0];
      const role = canManage(req.user ?? null)
        ? 'it'
        : holder && holder.employee_id === req.user?.id
          ? 'holder'
          : 'other';
      return {
        role,
        device: role === 'other' ? hideDeviceInternal(device, req.user) : device,
        holder: role === 'other' || !holder ? null : holder,
        site,
      };
    },
  );

  // นำเข้าหลายเครื่องจาก Excel (Serial ที่มีอยู่แล้วข้าม)
  app.post<{ Body: { rows: DeviceBody[] } }>(
    '/import',
    importRoute(bodyProps, ['device_type']),
    async (req, reply) => {
      const { rows } = req.body;
      for (const type of new Set(rows.map((r) => stripText(r.device_type ?? '')))) {
        await assertKnownDeviceType(type);
      }
      const result = await importRows(rows, REQUIRED, insertDevice, withAssetCodeLock);
      return reply.code(201).send(result);
    },
  );

  app.patch<{ Params: { id: number }; Body: DeviceBody }>(
    '/:id',
    { schema: { params: idParams, body: patchBody(bodyProps) } },
    async (req) => {
      const { id } = req.params;
      const body = cleanBody(req.body, REQUIRED);
      const current = await findDevice(id);
      if (!current) throw notFound('ไม่พบอุปกรณ์');
      await assertKnownDeviceType(body.device_type, current.device_type);
      // ลบรหัสทรัพย์สินไม่ได้ สติกเกอร์ที่ติดไว้จะสแกนไม่เจอ
      if (body.asset_code === null) throw badRequest('กรุณากรอกรหัสทรัพย์สิน');
      assertAssetCode(body.asset_code);
      await withTransaction(async (conn) => {
        // ปลดระวาง: ต้องไม่ถูกจองให้ใบที่รอจับคู่ และต้องบันทึกคืนจากคนที่ถืออยู่ก่อน
        // (ส่งซ่อมเปลี่ยนได้เลยแม้มีคนถืออยู่)
        if (body.status === 'RETIRED') {
          await assertNotAwaitingPairing(conn, id);
          await assertNotHeld(conn, id);
        }
        const found = await updateRow('devices', id, body, COLUMNS, conn).catch(rethrowDeviceDbError);
        if (found === 0) throw notFound('ไม่พบอุปกรณ์');
      });
      // เปลี่ยนรหัสทรัพย์สิน: จำเลขเดิมไว้ ไม่ให้เครื่องใหม่ได้รหัสที่สติกเกอร์เก่ายังใช้อยู่
      if (body.asset_code && body.asset_code.toLowerCase() !== String(current.asset_code ?? '').toLowerCase()) {
        await rememberAssetCode(current.asset_code);
      }
      return findDevice(id);
    },
  );

  // ประวัติการขออัพเกรดของเครื่องนี้ (ใบที่ผู้ขอเลือกเครื่องนี้) + สเปคที่เปลี่ยนตอนอนุมัติ
  // แผนก IT เห็นทุกใบที่ไม่ได้ยกเลิก แผนกอื่นเห็นเฉพาะที่อนุมัติแล้ว (หน้าอุปกรณ์ดูได้ทุกคน)
  app.get<{ Params: { id: number } }>(
    '/:id/upgrades',
    { schema: { params: idParams } },
    async (req) => {
      const { id } = req.params;
      const onlyApproved = !canManage(req.user ?? null);
      const [requests] = await pool.query<RowDataPacket[]>(
        `SELECT id, request_no, request_type, requester_name, employee_code, status, details,
                DATE_FORMAT(repair_accepted_at, '%Y-%m-%d %H:%i') AS repair_accepted_at,
                receipt_upgrade_items, receipt_accessories, review_note, reviewed_by_name,
                DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at,
                DATE_FORMAT(reviewed_at, '%Y-%m-%d %H:%i') AS reviewed_at
         FROM device_requests
         WHERE upgrade_device_id = ? AND request_type IN ('UPGRADE', 'REPAIR')
           AND ${onlyApproved ? "status = 'APPROVED'" : "status <> 'CANCELLED'"}
         ORDER BY created_at DESC, id DESC`,
        [id],
      );
      const [changes] = await pool.query<RowDataPacket[]>(
        `SELECT request_id, field, old_value, new_value
         FROM device_upgrades WHERE device_id = ? ORDER BY id ASC`,
        [id],
      );
      return requests.map((r) => ({
        ...r,
        receipt_accessories: r.receipt_accessories ? String(r.receipt_accessories).split(',') : [],
        changes: changes
          .filter((c) => c.request_id === r.id)
          .map(({ field, old_value, new_value }) => ({ field, old_value, new_value })),
      }));
    },
  );

  app.get<{ Params: { id: number } }>(
    '/:id/pictures',
    { schema: { params: idParams } },
    async (req) => {
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT id, device_id, slot_key, file_path, created_at FROM device_pictures WHERE device_id = ? ORDER BY id ASC',
        [req.params.id],
      );
      return rows;
    },
  );

  app.post<{ Params: { id: number } }>(
    '/:id/pictures',
    { schema: { params: idParams } },
    async (req, reply) => {
      const deviceId = req.params.id;
      if (!(await findDevice(deviceId))) throw notFound('ไม่พบอุปกรณ์');

      const saved: { slot_key: string; file_path: string }[] = [];
      for await (const part of req.files()) {
        const slotKey = part.fieldname;
        const ext = IMAGE_EXT[part.mimetype];
        if (!SLOT_PATTERN.test(slotKey)) {
          part.file.resume(); // ระบาย stream ทิ้งเพื่อไม่ให้ request ค้าง
          throw badRequest('ชื่อช่องรูปไม่ถูกต้อง');
        }
        if (!ext) {
          part.file.resume();
          throw badRequest('รองรับเฉพาะไฟล์รูปภาพ (.jpg, .png, .webp) เท่านั้น');
        }

        // ไฟล์ถูกจำกัดขนาดไว้ที่ multipart (5 MB) จึงอ่านเข้าหน่วยความจำได้
        let data: Buffer;
        try {
          data = await part.toBuffer();
        } catch (err) {
          if ((err as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
            throw new HttpError(413, 'รูปใหญ่เกิน 5 MB');
          }
          throw err;
        }
        // toBuffer() ไม่ throw เมื่อชนเพดานพอดีที่ chunk สุดท้าย (รูปถูกตัดแล้วบันทึกเงียบ ๆ)
        if (part.file.truncated) throw new HttpError(413, 'รูปใหญ่เกิน 5 MB');
        if (!looksLikeImage(part.mimetype, data)) {
          throw badRequest('ไฟล์ไม่ใช่รูปภาพที่ถูกต้อง');
        }
        // ตัดพิกัด GPS และข้อมูลแฝงอื่นในรูปก่อนบันทึก (ทุกแผนกเปิดดูรูปอุปกรณ์ได้)
        data = stripImageMetadata(part.mimetype, data);

        const fileName = `dev-${deviceId}-${slotKey}-${Date.now()}${ext}`;
        const publicUrl = `/uploads/devices/${fileName}`;
        await fs.writeFile(path.join(DEVICE_UPLOAD_DIR, fileName), data);

        // บันทึก DB ก่อน แล้วค่อยลบไฟล์เก่า: ถ้า DB ล้มเหลวรูปเดิมยังอยู่ครบ
        const [old] = await pool.query<RowDataPacket[]>(
          'SELECT file_path FROM device_pictures WHERE device_id = ? AND slot_key = ?',
          [deviceId, slotKey],
        );
        try {
          await pool.execute(
            `INSERT INTO device_pictures (device_id, slot_key, file_path)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE file_path = VALUES(file_path), created_at = CURRENT_TIMESTAMP`,
            [deviceId, slotKey, publicUrl],
          );
        } catch (err) {
          await removeUpload(publicUrl);
          throw err;
        }
        await removeUpload(old[0]?.file_path);

        saved.push({ slot_key: slotKey, file_path: publicUrl });
      }

      return reply.code(201).send({ uploaded: saved });
    },
  );

  app.delete<{ Params: { id: number; slotKey: string } }>(
    '/:id/pictures/:slotKey',
    {
      schema: {
        params: {
          type: 'object',
          required: ['id', 'slotKey'],
          properties: {
            id: idParams.properties.id,
            slotKey: { type: 'string', pattern: SLOT_PATTERN.source },
          },
        },
      },
    },
    async (req, reply) => {
      const { id, slotKey } = req.params;
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT file_path FROM device_pictures WHERE device_id = ? AND slot_key = ?',
        [id, slotKey],
      );
      await pool.execute('DELETE FROM device_pictures WHERE device_id = ? AND slot_key = ?', [
        id,
        slotKey,
      ]);
      await removeUpload(rows[0]?.file_path);
      return reply.code(204).send();
    },
  );

  // ลบถาวร: เฉพาะอุปกรณ์ที่ปลดระวางแล้ว และไม่เคยมีประวัติการเบิก
  // (เก็บประวัติเบิก-คืนไว้เสมอ ไม่ลบตามไปด้วย)
  app.delete<{ Params: { id: number } }>(
    '/:id',
    { schema: { params: idParams } },
    async (req, reply) => {
      const { id } = req.params;
      const device = await findDevice(id);
      if (!device) throw notFound('ไม่พบอุปกรณ์');
      if (device.status !== 'RETIRED') {
        throw conflict('ต้องปลดระวางอุปกรณ์ก่อน จึงจะลบออกจากระบบได้');
      }

      const historyMsg = (n: number) =>
        `อุปกรณ์นี้มีประวัติการเบิก ${n} รายการ ไม่สามารถลบได้ (เก็บไว้เป็นประวัติ)`;
      const n = await count('SELECT COUNT(*) AS n FROM device_assignments WHERE device_id = ?', [id]);
      if (n > 0) throw conflict(historyMsg(n));

      // แถวใน device_pictures ถูกลบตาม (ON DELETE CASCADE) แต่ไฟล์บนดิสก์ต้องลบเอง
      const [pictures] = await pool.query<RowDataPacket[]>(
        'SELECT file_path FROM device_pictures WHERE device_id = ?',
        [id],
      );
      // มีคนเบิกอุปกรณ์นี้ระหว่างที่ตรวจกับลบ: foreign key กันไว้ให้
      await pool
        .execute('DELETE FROM devices WHERE id = ?', [id])
        .catch((err) => rethrowDbError(err, { [DB_ERR.REFERENCED]: historyMsg(1) }));
      // จำเลขรหัสของเครื่องที่ลบ (รวมรหัสที่ IT ตั้งเอง) ไม่ให้เครื่องใหม่ได้เลขนี้ซ้ำ
      await rememberAssetCode(device.asset_code);
      await Promise.all(pictures.map((p) => removeUpload(p.file_path)));
      return reply.code(204).send();
    },
  );
};

export default devicesRoutes;
