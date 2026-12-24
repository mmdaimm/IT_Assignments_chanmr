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

const findLocation = async (db: Queryable, value: string) => {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT value, is_active FROM setting_options WHERE category = 'LOCATION' AND value = ?",
    [value],
  );
  return rows[0] as { value: string; is_active: number } | undefined;
};

/**
 * ตรวจสถานที่ทำงานที่จะบันทึก (location: undefined = ไม่ได้แก้ช่องนี้)
 * - ค่าเดิมที่ไม่ได้เปลี่ยน ผ่านเสมอ (แก้ช่องอื่นได้)
 * - เปลี่ยนเป็นสถานที่ที่ปิดโครงการแล้วไม่ได้
 * - สถานที่เดิมปิดโครงการแล้ว: ล้างเป็นค่าว่างไม่ได้ ต้องเลือกสถานที่ที่ยังเปิดอยู่
 * - onlyListed (หน้าโปรไฟล์): ต้องเป็นสถานที่ที่มีในตั้งค่า · ฝั่ง IT ค่าที่ไม่อยู่ในตั้งค่า (ข้อมูลเก่า) ไม่ตรวจ
 */
export async function assertLocationSelectable(
  db: Queryable,
  location: string | null | undefined,
  current: string | null | undefined,
  { onlyListed = false }: { onlyListed?: boolean } = {},
) {
  if (location === undefined) return;
  if (!location) {
    const cur = current ? await findLocation(db, current) : undefined;
    if (cur && !cur.is_active) {
      throw badRequest(`สถานที่ "${cur.value}" ปิดโครงการแล้ว กรุณาเลือกสถานที่ทำงานใหม่`);
    }
    return;
  }
  if (location.toLowerCase() === (current ?? '').toLowerCase()) return;
  const found = await findLocation(db, location);
  if (!found) {
    if (onlyListed) throw badRequest('กรุณาเลือกสถานที่ทำงานจากรายการ');
    return;
  }
  if (!found.is_active) {
    throw badRequest(`สถานที่ "${found.value}" ปิดโครงการแล้ว กรุณาเลือกสถานที่อื่น`);
  }
}
