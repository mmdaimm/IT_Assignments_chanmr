import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../db';
import { decryptRow } from '../lib/crypto';
import { hasSpecsSql } from '../lib/device-privacy';
import { HttpError } from '../lib/http';
import { nullableText, patchBody, text } from '../lib/schema';
import { assertContactUnique } from '../lib/contact';
import { assertLocationSelectable } from '../lib/location';
import { updateRow, withTransaction } from '../lib/sql';
import { cleanBody } from '../lib/text';

/* ========================================================================== */
/* ข้อมูลของพนักงานที่ log in อยู่ (หน้า "ข้อมูลส่วนตัว")                          */
/* ใช้ id จาก session เท่านั้น ไม่รับ id จาก client จึงดู/แก้ได้แค่ของตัวเอง          */
/* ========================================================================== */

// ช่องที่พนักงานแก้เองได้ (รหัสพนักงาน/แผนก/สถานะ/LINE แก้ได้เฉพาะแผนก IT ในหน้าพนักงาน)
// แผนกแก้เองไม่ได้ เพราะแผนกเป็นตัวกำหนดสิทธิ์ (ถ้าแก้ได้ ใครก็เปลี่ยนตัวเองเป็น IT ได้)
// เป็นทั้ง schema และ whitelist คอลัมน์: ช่องอื่นที่ส่งมาจะถูกตัดทิ้งก่อนถึง SQL
const editableProps = {
  first_name: text(100),
  last_name: text(100),
  location: nullableText(100),
  email: nullableText(255),
  phone: nullableText(20),
} as const;
const EDITABLE_COLUMNS = Object.keys(editableProps);

const requireUser = (req: FastifyRequest) => {
  if (!req.user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
  return req.user;
};

async function loadProfile(employeeId: number) {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, employee_code, first_name, last_name, department, location,
            email, phone, status, line_display_name, line_picture_url, line_linked_at,
            created_at
     FROM employees WHERE id = ?`,
    [employeeId],
  );
  const employee = rows[0];
  if (!employee) throw new HttpError(404, 'ไม่พบข้อมูลพนักงาน');

  // อุปกรณ์ที่ถืออยู่ตอนนี้ (ยังไม่คืน) พร้อมรายละเอียดทั้งหมด
  const [devices] = await pool.query<RowDataPacket[]>(
    `SELECT a.id AS assignment_id, a.assigned_at, a.note AS assignment_note, a.due_date,
            d.id, d.asset_code, d.device_name, d.device_type, d.brand, d.model, d.serial_number,
            d.teamview_id, d.color, d.monitor,
            -- ประเภทที่ไม่มีช่องสเปค: ไม่แสดงค่าที่ค้างจากประเภทเดิม (ยังเก็บไว้ใน DB)
            IF(${hasSpecsSql('d')}, d.cpu, NULL) AS cpu, IF(${hasSpecsSql('d')}, d.vga, NULL) AS vga,
            IF(${hasSpecsSql('d')}, d.ram, NULL) AS ram, IF(${hasSpecsSql('d')}, d.hdd, NULL) AS hdd,
            d.purchase_date, d.warranty_expiry, d.status, d.notes,
            -- ใบขอคืนที่ยังไม่จบของการจับคู่นี้ (ฟอร์มขอคืนเลือกเครื่องนี้ซ้ำไม่ได้)
            (SELECT r.request_no FROM device_requests r
              WHERE r.request_type = 'RETURN' AND r.return_assignment_id = a.id
                AND r.status IN ('PENDING', 'APPROVED')
              ORDER BY r.id LIMIT 1) AS open_return_no,
            (SELECT r.status FROM device_requests r
              WHERE r.request_type = 'RETURN' AND r.return_assignment_id = a.id
                AND r.status IN ('PENDING', 'APPROVED')
              ORDER BY r.id LIMIT 1) AS open_return_status,
            (SELECT r.request_no FROM device_requests r
              WHERE r.request_type = 'UPGRADE' AND r.upgrade_device_id = a.device_id
                AND r.employee_id = a.employee_id AND r.status = 'PENDING'
              ORDER BY r.id LIMIT 1) AS open_upgrade_no,
            -- ใบโอนย้ายที่มีเครื่องนี้และยังรออนุมัติ (ขอคืน/อัพเกรด/โอนซ้ำไม่ได้)
            (SELECT r.request_no FROM device_request_items i
               JOIN device_requests r ON r.id = i.request_id
              WHERE i.device_id = a.device_id AND r.request_type = 'TRANSFER' AND r.status = 'PENDING'
              ORDER BY r.id LIMIT 1) AS open_transfer_no,
            -- คำขอขยายเวลายืมที่รอ IT อยู่ (ขอซ้ำไม่ได้จนกว่าจะตรวจหรือยกเลิก)
            (SELECT x.id FROM due_extension_requests x
              WHERE x.assignment_id = a.id AND x.status = 'PENDING' LIMIT 1) AS pending_extension_id,
            (SELECT DATE_FORMAT(x.new_due, '%Y-%m-%d') FROM due_extension_requests x
              WHERE x.assignment_id = a.id AND x.status = 'PENDING' LIMIT 1) AS pending_extension_due,
            -- ผลคำขอขยายเวลาครั้งล่าสุดที่ไม่อนุมัติ (แสดงเหตุผลให้ผู้ยืมเห็น)
            (SELECT x.review_note FROM due_extension_requests x
              WHERE x.assignment_id = a.id AND x.status = 'REJECTED'
                AND x.id = (SELECT MAX(y.id) FROM due_extension_requests y
                             WHERE y.assignment_id = a.id AND y.status <> 'CANCELLED')) AS extension_rejected_note
     FROM device_assignments a
     JOIN devices d ON d.id = a.device_id
     WHERE a.employee_id = ? AND a.returned_at IS NULL
     ORDER BY a.assigned_at DESC, a.id DESC`,
    [employeeId],
  );

  // รูปของอุปกรณ์ทุกชิ้นในครั้งเดียว แล้วแจกให้แต่ละชิ้น
  const ids = devices.map((d) => d.id as number);
  const pictures: Record<number, RowDataPacket[]> = {};
  if (ids.length > 0) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, device_id, slot_key, file_path, created_at
       FROM device_pictures WHERE device_id IN (?) ORDER BY id`,
      [ids],
    );
    for (const p of rows) (pictures[p.device_id] ??= []).push(p);
  }

  return {
    ...decryptRow('employees', employee),
    devices: devices.map((d) => ({ ...decryptRow('devices', d), pictures: pictures[d.id] ?? [] })),
  };
}

const profileRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async (req) => loadProfile(requireUser(req).id));

  app.patch<{ Body: Record<string, string | null> }>(
    '/',
    { schema: { body: patchBody(editableProps) } },
    async (req) => {
      const user = requireUser(req);
      const body = cleanBody(req.body, { first_name: 'ชื่อ', last_name: 'นามสกุล' });
      await withTransaction(async (conn) => {
        const [cur] = await conn.query<RowDataPacket[]>('SELECT location FROM employees WHERE id = ? FOR UPDATE', [
          user.id,
        ]);
        // เลือกสถานที่ที่ปิดโครงการแล้วไม่ได้
        await assertLocationSelectable(conn, body.location, cur[0]?.location, { onlyListed: true });
        // เบอร์และอีเมลห้ามซ้ำกับคนอื่น (ไม่บอกว่าซ้ำกับใคร)
        await assertContactUnique(conn, body, user.id);
        await updateRow('employees', user.id, body, EDITABLE_COLUMNS, conn);
      });
      return loadProfile(user.id);
    },
  );
};

export default profileRoutes;
