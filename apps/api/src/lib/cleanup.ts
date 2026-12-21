import type { FastifyBaseLogger } from 'fastify';
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../db';

/* ========================================================================== */
/* ลบข้อมูลเก่าที่ไม่ใช้แล้ว: ทำตอน API เริ่มทำงาน แล้วทำซ้ำทุก 24 ชั่วโมง                */
/* - activity_logs เก่ากว่า ACTIVITY_LOG_RETENTION_DAYS วัน (ค่าเริ่มต้น 365 วัน)    */
/* - session ที่หมดอายุแล้ว (เดิมลบเฉพาะตอนมีคน log in)                              */
/* - คำขอผูก LINE ที่หมดอายุแล้ว และจำนวนครั้งที่กรอกผิดที่พ้นเวลาพักแล้ว                                                    */
/* ========================================================================== */

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RETENTION_DAYS = 365;

/** จำนวนวันที่เก็บ log ไว้ ค่าผิดรูปแบบหรือน้อยกว่า 1 ใช้ค่าเริ่มต้น */
const retentionDays = () => {
  const days = Number(process.env.ACTIVITY_LOG_RETENTION_DAYS);
  return Number.isInteger(days) && days >= 1 ? days : DEFAULT_RETENTION_DAYS;
};

async function deleteRows(sql: string, params: (string | number)[] = []) {
  const [res] = await pool.execute<ResultSetHeader>(sql, params);
  return res.affectedRows;
}

/** ลบข้อมูลเก่าหนึ่งรอบ ล้มเหลวแค่เขียน log ไม่ทำให้ API หยุด */
export async function runCleanup(log: FastifyBaseLogger) {
  try {
    const days = retentionDays();
    const logs = await deleteRows(
      'DELETE FROM activity_logs WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)',
      [days],
    );
    const sessions = await deleteRows('DELETE FROM sessions WHERE expires_at < NOW()');
    const links = await deleteRows('DELETE FROM line_link_requests WHERE expires_at < NOW()');
    await deleteRows('DELETE FROM line_link_attempts WHERE last_at < NOW() - INTERVAL 1 DAY');
    if (logs + sessions + links > 0) {
      log.info({ logs, sessions, links, retentionDays: days }, 'ลบข้อมูลเก่าแล้ว');
    }
  } catch (err) {
    log.error({ err }, 'ลบข้อมูลเก่าไม่สำเร็จ');
  }
}

/** เริ่มรอบแรกทันที แล้วทำซ้ำทุก 24 ชั่วโมง คืนฟังก์ชันสำหรับหยุด (ตอนปิด server) */
export function scheduleCleanup(log: FastifyBaseLogger) {
  void runCleanup(log);
  const timer = setInterval(() => void runCleanup(log), DAY_MS);
  // ไม่ให้ timer นี้ทำให้ process ค้างตอนสั่งปิด
  timer.unref();
  return () => clearInterval(timer);
}
