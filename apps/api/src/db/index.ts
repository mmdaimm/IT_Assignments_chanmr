import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';

/**
 * เข้ารหัสการเชื่อมต่อ DB (TLS) และตรวจว่าเป็น DB ตัวจริง ต่อไม่ได้ = error ไม่ถอยกลับไปส่งแบบไม่เข้ารหัส
 * - DB_SSL_CA = ไฟล์ CA ที่ออกใบรับรองให้ DB (docker compose production สร้างให้, MySQL ทั่วไปคือ ca.pem ใน data dir)
 * - DB_SSL=true โดยไม่ตั้ง DB_SSL_CA = ใบรับรองจาก CA สาธารณะ (เช่น DB บน cloud) ตรวจชื่อ host ด้วย
 */
const caFile = process.env.DB_SSL_CA;
export const DB_TLS = Boolean(caFile) || process.env.DB_SSL === 'true';
const ssl = DB_TLS
  ? {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
      ...(caFile ? { ca: readFileSync(caFile) } : { verifyIdentity: true }),
    }
  : undefined;

export const pool = mysql.createPool({
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  ssl,
  charset: 'utf8mb4_unicode_ci',
  dateStrings: true, // คืนวันที่เป็น 'YYYY-MM-DD' ไม่ใช่ Date object
  // MySQL 8.4 (caching_sha2_password) ต้องเปิดตัวเลือกนี้ถ้าไม่ได้ใช้ TLS
  // เปิดเฉพาะเมื่อ API กับ DB อยู่ในเครือข่ายส่วนตัวเดียวกัน (เช่น Docker network)
  allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY === 'true',
});