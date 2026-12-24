import type { RowDataPacket } from 'mysql2';
import { pool } from '../db';
import { MANAGER_DEPARTMENT } from './auth';
import { docName } from './request-doc';

/* แจ้งเตือนในเว็บ (กระดิ่งมุมขวาบน) ผู้ใช้เห็นเมื่อเปิดเว็บ ไม่ส่งออกไปภายนอก */

export type Notice = {
  kind: string;
  title: string;
  body?: string | null;
  /** path ในเว็บที่กดแล้วไป */
  link?: string | null;
  /** กันแจ้งซ้ำ (ผู้รับคนเดิม + key เดิม = ไม่เพิ่มแถวใหม่) */
  dedupeKey?: string | null;
};

const clip = (s: string | null | undefined, n: number) =>
  s ? (s.length > n ? `${s.slice(0, n - 1)}…` : s) : null;

const values = (n: Notice) => [
  n.kind,
  clip(n.title, 200),
  clip(n.body, 255),
  n.link ?? null,
  n.dedupeKey ?? null,
];

// การแจ้งเตือนเป็นงานเสริม: ล้มเหลวก็ไม่ให้งานหลัก (อนุมัติ/อัปโหลด ฯลฯ) ล้มตาม
const quietly = (p: Promise<unknown>) =>
  p.catch((err) => console.error('notification failed', err));

/** แจ้งพนักงานคนเดียว (คนที่ลาออกแล้วไม่แจ้ง เพราะ log in ไม่ได้) */
export const notifyEmployee = (employeeId: number, n: Notice) =>
  quietly(
    pool.query(
      `INSERT IGNORE INTO notifications (employee_id, kind, title, body, link, dedupe_key)
       SELECT id, ?, ?, ?, ?, ? FROM employees WHERE id = ? AND status = 'ACTIVE'`,
      [...values(n), employeeId],
    ),
  );

/**
 * สถานที่ทำงานปิดโครงการแล้ว: แจ้งพนักงานที่ยังทำงานอยู่ที่สถานที่นั้นให้แก้สถานที่ที่หน้าข้อมูลส่วนตัว
 * ใช้ทั้งตอน IT ปิดโครงการ และตอนผู้ใช้เปิดเว็บ (กันซ้ำด้วย key เดียวกัน = แจ้งครั้งเดียวต่อสถานที่)
 */
export const locationClosedNotice = (location: string): Notice => ({
  kind: 'LOCATION_CLOSED',
  title: `สถานที่ทำงาน "${location}" ปิดโครงการแล้ว`,
  body: 'กรุณาแก้ไขสถานที่ทำงานที่หน้าข้อมูลส่วนตัว ก่อนส่งใบขอหรือทำรายการอื่น',
  link: '/profile',
  dedupeKey: `location-closed:${location}`.slice(0, 100),
});

/**
 * IT เพิ่งปิดโครงการ: ลบแจ้งเตือนปิดโครงการรอบก่อนของสถานที่นี้ (ถ้าเคยปิดแล้วเปิดกลับ) แล้วแจ้งใหม่
 * ไม่งั้น key กันซ้ำเดิมจะทำให้คนที่อ่านแจ้งเตือนรอบก่อนไปแล้วไม่ได้รับแจ้งอีก
 */
export const notifyLocationClosed = async (location: string) => {
  const n = locationClosedNotice(location);
  await quietly(
    pool.query("DELETE FROM notifications WHERE kind = 'LOCATION_CLOSED' AND dedupe_key = ?", [n.dedupeKey]),
  );
  await notifyLocation(location, n);
};

/** แจ้งพนักงานที่ยังทำงานอยู่ทุกคนที่อยู่สถานที่นี้ */
export const notifyLocation = (location: string, n: Notice) =>
  quietly(
    pool.query(
      `INSERT IGNORE INTO notifications (employee_id, kind, title, body, link, dedupe_key)
       SELECT id, ?, ?, ?, ?, ? FROM employees WHERE status = 'ACTIVE' AND location = ?`,
      [...values(n), location],
    ),
  );

/** แจ้งทุกคนในแผนก IT (ยกเว้นคนที่ทำเอง) */
export const notifyIT = (n: Notice, exceptId?: number | null) =>
  quietly(
    pool.query(
      `INSERT IGNORE INTO notifications (employee_id, kind, title, body, link, dedupe_key)
       SELECT id, ?, ?, ?, ?, ? FROM employees
        WHERE status = 'ACTIVE' AND UPPER(TRIM(department)) = ? AND id <> ?`,
      [...values(n), MANAGER_DEPARTMENT, exceptId ?? 0],
    ),
  );

/**
 * แจ้งเจ้าของใบขอ ข้อความสร้างจากข้อมูลใบ (doc = ชื่อเอกสาร เช่น ใบเบิก/ใบแจ้งซ่อม)
 * ผู้ทำเป็นเจ้าของใบเอง (เช่น IT ส่งใบของตัวเอง) ไม่ต้องแจ้ง
 */
export const notifyRequestOwner = async (
  requestId: number,
  actorId: number | null | undefined,
  make: (r: { request_no: string; doc: string; repair: boolean }) => Omit<Notice, 'link'>,
) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT employee_id, request_no, request_type FROM device_requests WHERE id = ?',
    [requestId],
  );
  const r = rows[0];
  if (!r || r.employee_id === actorId) return;
  await notifyEmployee(r.employee_id, {
    ...make({ request_no: r.request_no, doc: docName(r.request_type), repair: r.request_type === 'REPAIR' }),
    link: '/request',
  });
};
