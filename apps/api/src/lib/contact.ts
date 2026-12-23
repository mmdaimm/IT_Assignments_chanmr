import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { normalizePhone } from './auth';
import { decryptText } from './crypto';
import { conflict } from './http';

/* ========================================================================== */
/* เบอร์โทรและอีเมลของพนักงานห้ามซ้ำกับคนอื่น                                       */
/* ต้องเรียกใน transaction: ล็อกแถวพนักงานไว้ กัน 2 คำขอบันทึกค่าเดียวกันพร้อมกัน       */
/* exceptId = พนักงานที่กำลังแก้ (ไม่เทียบกับค่าของตัวเอง) · ค่าว่าง/ไม่ส่งมา = ไม่ตรวจ    */
/* showOwner = IT เห็นว่าซ้ำกับใคร ส่วนผู้ใช้ทั่วไปได้แค่ข้อความกลาง ๆ                   */
/* ========================================================================== */

const duplicate = (what: string, ownerCode: string, showOwner: boolean) =>
  conflict(
    showOwner
      ? `${what}นี้ซ้ำกับพนักงานรหัส ${ownerCode}`
      : `${what}นี้มีพนักงานคนอื่นใช้อยู่แล้ว กรุณาตรวจสอบหรือติดต่อฝ่าย IT`,
  );

/**
 * เบอร์โทร: เทียบแบบตัวเลขล้วน ("081-234-5678" = "0812345678" = "+66812345678")
 * คอลัมน์ phone เข้ารหัสแบบสุ่ม IV จึงตั้ง UNIQUE ใน DB ไม่ได้ ต้องถอดแล้วเทียบในโค้ด
 */
export async function assertPhoneUnique(
  conn: PoolConnection,
  phone: string | null | undefined,
  exceptId: number | null,
  showOwner = false,
) {
  const wanted = phone ? normalizePhone(phone) : '';
  if (!wanted) return;
  const [rows] = await conn.query<RowDataPacket[]>(
    'SELECT id, employee_code, phone FROM employees WHERE phone IS NOT NULL FOR UPDATE',
  );
  const owner = rows.find(
    (r) => r.id !== exceptId && normalizePhone(decryptText(r.phone, 'employees.phone')) === wanted,
  );
  if (owner) throw duplicate('เบอร์โทร', owner.employee_code, showOwner);
}

/** อีเมล: ไม่สนตัวพิมพ์เล็ก/ใหญ่และช่องว่างหัวท้าย (เก็บแบบไม่เข้ารหัส เทียบใน SQL ได้) */
export async function assertEmailUnique(
  conn: PoolConnection,
  email: string | null | undefined,
  exceptId: number | null,
  showOwner = false,
) {
  const wanted = email?.trim().toLowerCase();
  if (!wanted) return;
  const [rows] = await conn.query<RowDataPacket[]>(
    'SELECT id, employee_code, email FROM employees WHERE email IS NOT NULL FOR UPDATE',
  );
  const owner = rows.find((r) => r.id !== exceptId && String(r.email).trim().toLowerCase() === wanted);
  if (owner) throw duplicate('อีเมล', owner.employee_code, showOwner);
}

/** ตรวจทั้งเบอร์โทรและอีเมล (ช่องที่ไม่ได้ส่งมาไม่ตรวจ) */
export async function assertContactUnique(
  conn: PoolConnection,
  body: { phone?: string | null; email?: string | null },
  exceptId: number | null,
  showOwner = false,
) {
  await assertPhoneUnique(conn, body.phone, exceptId, showOwner);
  await assertEmailUnique(conn, body.email, exceptId, showOwner);
}
