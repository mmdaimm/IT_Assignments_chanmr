import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { pool } from '../db';
import { badRequest, conflict } from './http';

/* ========================================================================== */
/* สถานที่ทำงานที่ปิดโครงการแล้ว (setting_options LOCATION ที่ is_active = false)       */
/* พนักงานที่ยังอยู่สถานที่นั้นต้องแก้สถานที่ทำงานที่หน้าโปรไฟล์ก่อน จึงจะทำรายการได้      */
/* ========================================================================== */

type Queryable = Pick<PoolConnection, 'query'>;

/** สถานที่ทำงานของพนักงานคนนี้ ถ้าปิดโครงการแล้ว (null = ยังเปิดอยู่ ไม่มี หรือไม่อยู่ในตั้งค่า) */
export async function closedLocationOf(employeeId: number, db: Queryable = pool) {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT e.location FROM employees e
       JOIN setting_options o ON o.category = 'LOCATION' AND o.value = e.location AND NOT o.is_active
      WHERE e.id = ?`,
    [employeeId],
  );
  return (rows[0]?.location as string | undefined) ?? null;
}

/** ส่งใบขอ/คำขอขยายเวลาด้วยตัวเองไม่ได้ จนกว่าจะแก้สถานที่ทำงานที่ปิดโครงการแล้ว */
export async function assertOwnLocationOpen(employeeId: number) {
  const location = await closedLocationOf(employeeId);
  if (location) {
    throw conflict(
      `สถานที่ทำงาน "${location}" ปิดโครงการแล้ว กรุณาแก้ไขสถานที่ทำงานที่หน้าข้อมูลส่วนตัวก่อนทำรายการ`,
    );
  }
}

/**
 * เปลี่ยนสถานที่ทำงานเป็นสถานที่ที่ปิดโครงการแล้วไม่ได้ (ค่าเดิมที่ไม่ได้เปลี่ยนผ่าน เพื่อแก้ช่องอื่นได้)
 * ค่าที่ไม่อยู่ในตั้งค่า (ข้อมูลเก่า) ไม่ตรวจ
 */
export async function assertLocationSelectable(
  db: Queryable,
  location: string | null | undefined,
  current: string | null | undefined,
) {
  if (!location || location.toLowerCase() === (current ?? '').toLowerCase()) return;
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT value, is_active FROM setting_options WHERE category = 'LOCATION' AND value = ?",
    [location],
  );
  if (rows[0] && !rows[0].is_active) {
    throw badRequest(`สถานที่ "${rows[0].value}" ปิดโครงการแล้ว กรุณาเลือกสถานที่อื่น`);
  }
}
