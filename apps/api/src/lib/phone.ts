import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { normalizePhone } from './auth';
import { decryptText } from './crypto';
import { conflict } from './http';

/**
 * เบอร์โทรห้ามซ้ำกับพนักงานคนอื่น (เทียบแบบตัวเลขล้วน "081-234-5678" = "0812345678" = "+66812345678")
 * คอลัมน์ phone เข้ารหัสแบบสุ่ม IV จึงตั้ง UNIQUE ใน DB ไม่ได้ ต้องถอดแล้วเทียบในโค้ด
 * ต้องเรียกใน transaction: ล็อกแถวพนักงานที่มีเบอร์ไว้ กัน 2 คำขอบันทึกเบอร์เดียวกันพร้อมกัน
 * exceptId = พนักงานที่กำลังแก้ (ไม่เทียบกับเบอร์ของตัวเอง) · ค่าว่าง/ไม่ส่งมา = ไม่ตรวจ
 */
export async function assertPhoneUnique(
  conn: PoolConnection,
  phone: string | null | undefined,
  exceptId: number | null,
  /** IT เห็นว่าซ้ำกับใคร ส่วนผู้ใช้ทั่วไปได้แค่ข้อความกลาง ๆ */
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
  if (owner) {
    throw conflict(
      showOwner
        ? `เบอร์โทรนี้ซ้ำกับพนักงานรหัส ${owner.employee_code}`
        : 'เบอร์โทรนี้มีพนักงานคนอื่นใช้อยู่แล้ว กรุณาตรวจสอบหรือติดต่อฝ่าย IT',
    );
  }
}
