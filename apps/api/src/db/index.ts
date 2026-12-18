import mysql from 'mysql2/promise';

export const pool = mysql.createPool({
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4_unicode_ci',
  dateStrings: true, // คืนวันที่เป็น 'YYYY-MM-DD' ไม่ใช่ Date object
  // MySQL 8.4 (caching_sha2_password) ต้องเปิดตัวเลือกนี้ถ้าไม่ได้ใช้ TLS
  // เปิดเฉพาะเมื่อ API กับ DB อยู่ในเครือข่ายส่วนตัวเดียวกัน (เช่น Docker network)
  allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY === 'true',
});