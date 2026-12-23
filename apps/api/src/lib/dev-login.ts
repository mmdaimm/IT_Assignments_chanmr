import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../db';
import { MANAGER_DEPARTMENT } from './auth';

/* ========================================================================== */
/* ทางเข้าพิเศษตอนพัฒนา (dev): เข้าเป็นพนักงาน IT ทดสอบได้ทันที ไม่ต้องผ่าน LINE          */
/*                                                                            */
/* เปิดได้เฉพาะเมื่อตั้ง DEV_LOGIN=true ตรง ๆ (ไม่ตั้ง = ปิดเสมอ ทั้ง dev และ production) */
/* - ตั้งไว้เฉพาะใน docker-compose.yml (dev) ชุด production / standalone ไม่ส่งค่านี้เข้า   */
/* - cookie แบบ secure (COOKIE_SECURE=true = ใช้ผ่าน https บน server จริง) ปิดให้เสมอ      */
/* - หน้าเว็บแสดงปุ่มเฉพาะตอนรัน next dev (build แบบ production ไม่มีปุ่ม)                 */
/* ========================================================================== */

export const DEV_LOGIN =
  process.env.DEV_LOGIN === 'true' && process.env.COOKIE_SECURE !== 'true';

/** พนักงาน IT ทดสอบที่ใช้เข้าทางนี้ (สร้างให้เองครั้งแรก) */
export const DEV_EMPLOYEE_CODE = 'DEV-IT';

/**
 * หา (หรือสร้าง) พนักงาน IT ทดสอบ ให้สถานะทำงานอยู่และอยู่แผนก IT เสมอ
 * คืน id และชื่อไว้บันทึกการใช้งาน
 */
export async function ensureDevEmployee() {
  await pool.execute<ResultSetHeader>(
    `INSERT INTO employees (employee_code, first_name, last_name, department, status)
     VALUES (?, 'Dev', 'IT (ทดสอบ)', ?, 'ACTIVE')
     ON DUPLICATE KEY UPDATE department = VALUES(department), status = 'ACTIVE'`,
    [DEV_EMPLOYEE_CODE, MANAGER_DEPARTMENT],
  );
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT id, employee_code, first_name, last_name FROM employees WHERE employee_code = ?',
    [DEV_EMPLOYEE_CODE],
  );
  return rows[0] as { id: number; employee_code: string; first_name: string; last_name: string };
}
