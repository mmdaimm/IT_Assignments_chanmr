import { assertPhoneUnique } from './contact';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyBaseLogger } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../db';
import { AUTH_ENABLED, MANAGER_DEPARTMENT } from './auth';
import { DB_ERR, HttpError, conflict, rethrowDbError } from './http';
import { count, insertRow } from './sql';

/* ========================================================================== */
/* ตั้งค่าระบบครั้งแรก: DB ใหม่ยังไม่มีใครเข้าได้ ใช้ SETUP_CODE สร้าง IT คนแรก      */
/* เปิดเฉพาะตอนที่ยังไม่มีพนักงานแผนก IT ที่ทำงานอยู่ มีแล้วปิดเองทันที              */
/* (หน้าเว็บย้าย/ปิด IT คนสุดท้ายไม่ได้ จึงไม่กลับมาเปิดเองอีก)                      */
/* ========================================================================== */

const MIN_CODE_LENGTH = 12;
const CODE = process.env.SETUP_CODE?.trim() ?? '';
const CODE_OK = AUTH_ENABLED && CODE.length >= MIN_CODE_LENGTH;

/** เข้าด้วยรหัสติดตั้ง อยู่ในระบบได้สั้นกว่า log in ด้วย LINE */
export const SETUP_SESSION_TTL_SEC = 8 * 60 * 60;

const countManagers = (db: Parameters<typeof count>[2] = pool) =>
  count(
    "SELECT COUNT(*) AS n FROM employees WHERE status = 'ACTIVE' AND UPPER(TRIM(department)) = ?",
    [MANAGER_DEPARTMENT],
    db,
  );

export const isSetupOpen = async () => CODE_OK && (await countManagers()) === 0;

/** เตือนตอนเริ่ม API ถ้าตั้งรหัสสั้นเกินไป (ถือว่าไม่ได้ตั้ง) */
export function warnSetupCode(log: FastifyBaseLogger) {
  if (AUTH_ENABLED && CODE && !CODE_OK) {
    log.warn(`SETUP_CODE ต้องยาวอย่างน้อย ${MIN_CODE_LENGTH} ตัวอักษร ตอนนี้จึงยังใช้ตั้งค่าครั้งแรกไม่ได้`);
  }
}

// นับรวมทั้งระบบ ไม่แยกตาม IP (เปลี่ยน IP แล้วเดาต่อไม่ได้) เก็บในหน่วยความจำ restart API = เริ่มนับใหม่
const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
let failed = 0;
let lockedUntil = 0;

const digest = (value: string) => createHash('sha256').update(value).digest();

/** ตรวจรหัสติดตั้ง ผิด = 400, ผิดครบแล้ว = 429 */
export function assertSetupCode(input: string) {
  const wait = lockedUntil - Date.now();
  if (wait > 0) {
    throw new HttpError(429, `กรอกรหัสติดตั้งผิดหลายครั้ง กรุณารออีก ${Math.ceil(wait / 60_000)} นาทีแล้วลองใหม่`);
  }
  if (timingSafeEqual(digest(input.trim()), digest(CODE))) {
    failed = 0;
    return;
  }
  failed += 1;
  if (failed >= MAX_ATTEMPTS) {
    failed = 0;
    lockedUntil = Date.now() + LOCK_MS;
  }
  throw new HttpError(400, 'รหัสติดตั้งไม่ถูกต้อง');
}

export type FirstManager = {
  employee_code: string;
  first_name: string;
  last_name: string;
  phone: string;
};

export const setupClosed = () =>
  conflict('ระบบตั้งค่าครั้งแรกปิดแล้ว กรุณาเข้าสู่ระบบด้วย LINE');

/** สร้างพนักงาน IT คนแรก คืน id (GET_LOCK กันกดพร้อมกันแล้วได้ IT 2 คน) */
export async function createFirstManager(input: FirstManager): Promise<number> {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query<RowDataPacket[]>("SELECT GET_LOCK('mrm_first_setup', 5) AS ok");
    if (Number(rows[0].ok) !== 1) throw conflict('มีคนกำลังตั้งค่าระบบอยู่ กรุณาลองใหม่อีกครั้ง');
    try {
      if ((await countManagers(conn)) > 0) throw setupClosed();
      await assertPhoneUnique(conn, input.phone, null);
      return await insertRow(
        'employees',
        { ...input, department: MANAGER_DEPARTMENT, status: 'ACTIVE' },
        ['employee_code', 'first_name', 'last_name', 'phone', 'department', 'status'],
        conn,
      ).catch((err) => rethrowDbError(err, { [DB_ERR.DUPLICATE]: 'รหัสพนักงานนี้มีอยู่แล้ว' }));
    } finally {
      await conn.query("SELECT RELEASE_LOCK('mrm_first_setup')");
    }
  } finally {
    conn.release();
  }
}
