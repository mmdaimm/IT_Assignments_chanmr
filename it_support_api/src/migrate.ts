import type { FastifyBaseLogger } from 'fastify';
import { pool } from './db';

// ไฟล์ใน database/init รันเฉพาะตอนสร้าง DB ครั้งแรก (volume ว่าง)
// ตารางที่เพิ่มทีหลังจึงต้องสร้างตอน API เริ่มทำงานด้วย
// ทุกคำสั่งต้องรันซ้ำได้โดยไม่เสียหาย (IF NOT EXISTS)
const MIGRATIONS: { name: string; sql: string }[] = [
  {
    name: 'device_pictures',
    sql: `
      CREATE TABLE IF NOT EXISTS device_pictures (
        id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        device_id  INT UNSIGNED NOT NULL,
        slot_key   VARCHAR(50) NOT NULL,
        file_path  VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_device_slot (device_id, slot_key),
        CONSTRAINT fk_pic_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
      )`,
  },
];

/**
 * สร้างตารางที่ยังไม่มี ถ้า DB ยังไม่พร้อม (เช่นยังไม่เปิด) จะ log ไว้แล้วให้ API ทำงานต่อ
 * /health จะบอกว่า DB down และ migration จะรันใหม่ตอน restart API ครั้งถัดไป
 */
export async function runMigrations(log: FastifyBaseLogger) {
  for (const m of MIGRATIONS) {
    try {
      await pool.query(m.sql);
    } catch (err) {
      log.error({ err, migration: m.name }, 'migration ไม่สำเร็จ');
      return;
    }
  }
  log.info('migrations ok');
}
