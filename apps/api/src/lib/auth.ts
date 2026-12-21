import { createHash, randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../db';

/* ========================================================================== */
/* session + cookie                                                           */
/* token จริงอยู่ใน cookie ของ browser เท่านั้น ใน DB เก็บแค่ hash (sha256)       */
/* ถ้า DB รั่ว ก็เอาไปสวมรอย session ไม่ได้                                      */
/* ========================================================================== */

export const SESSION_COOKIE = 'sid';
export const SESSION_TTL_SEC = 7 * 24 * 60 * 60; // 7 วัน

export type SessionUser = {
  id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  department: string | null;
  line_display_name: string | null;
  line_picture_url: string | null;
};

declare module 'fastify' {
  interface FastifyRequest {
    /** พนักงานที่ log in อยู่ (null = ยังไม่ log in) ตั้งค่าใน hook ของ server.ts */
    user: SessionUser | null;
  }
  interface FastifyContextConfig {
    /**
     * route ที่พนักงานทุกแผนกเพิ่ม/แก้ได้ (เช่น ส่งใบขอเบิกของตัวเอง)
     * ไม่ตั้ง = เฉพาะแผนก IT สำหรับ POST/PATCH/DELETE (ตรวจใน server.ts)
     */
    anyEmployee?: boolean;
  }
}

/* ------------------------------- สิทธิ์ ------------------------------- */

/**
 * แผนกที่เพิ่ม/แก้ไข/ลบข้อมูลได้ (อุปกรณ์, พนักงาน, การจับคู่, ตั้งค่า)
 * แผนกอื่นดูได้อย่างเดียว และแก้ได้แค่ข้อมูลของตัวเองที่ /profile
 * เทียบกับชื่อแผนกในตาราง employees (ถ้าเปลี่ยนชื่อแผนก IT ในหน้า Setting ต้องแก้ตรงนี้ด้วย)
 */
export const MANAGER_DEPARTMENT = 'IT';

/**
 * ค่า true/false จาก env ที่ไม่ได้ตั้ง: production (NODE_ENV=production) = เปิด, dev = ปิด
 * กันลืมตั้งค่าบน server จริงแล้วระบบเปิดโล่ง ปิดบน production ได้ด้วยการตั้งเป็น false ตรง ๆ เท่านั้น
 */
export const flag = (value: string | undefined) =>
  value === 'true' || (value !== 'false' && process.env.NODE_ENV === 'production');

/** เปิดระบบ log in (ปิด = ทุก API เข้าได้โดยไม่ต้อง log in ใช้ตอนพัฒนาเท่านั้น) */
export const AUTH_ENABLED = flag(process.env.AUTH_ENABLED);

/** ปิดระบบ log in อยู่ = ทุกคนจัดการได้ (เหมือนก่อนมีระบบ log in) */
export const canManage = (user: SessionUser | null) =>
  !AUTH_ENABLED || user?.department?.trim().toUpperCase() === MANAGER_DEPARTMENT;

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/* -------------------------------- cookie -------------------------------- */

// cookie ส่งผ่าน HTTPS เท่านั้น: production เปิดเป็นค่าเริ่มต้น
// ทดสอบ production บน http://localhost ต้องตั้ง COOKIE_SECURE=false ไม่งั้น log in ไม่ติด
const secure = flag(process.env.COOKIE_SECURE);

export function readCookie(req: FastifyRequest, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      return decodeURIComponent(part.slice(i + 1).trim());
    }
  }
  return undefined;
}

/**
 * ตั้ง cookie แบบ httpOnly (JavaScript ในหน้าเว็บอ่านไม่ได้)
 * SameSite=Lax: ส่ง cookie ตอน LINE redirect กลับมา (GET ทั้งหน้า) แต่ไม่ส่งกับ POST จากเว็บอื่น
 * maxAge = 0 คือลบ cookie
 */
export function setCookie(reply: FastifyReply, name: string, value: string, maxAge: number) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (secure) parts.push('Secure');
  // Fastify ต่อท้าย set-cookie ให้เองทุกครั้งที่เรียก (ไม่ทับของเดิม)
  reply.header('set-cookie', parts.join('; '));
}

export const clearCookie = (reply: FastifyReply, name: string) => setCookie(reply, name, '', 0);

/* -------------------------------- session ------------------------------- */

/** สร้าง session ใหม่ให้พนักงาน แล้วตั้ง cookie */
export async function startSession(
  reply: FastifyReply,
  employeeId: number,
  ttlSec = SESSION_TTL_SEC,
) {
  const token = newToken();
  await pool.execute(
    `INSERT INTO sessions (token_hash, employee_id, expires_at)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? SECOND))`,
    [hashToken(token), employeeId, ttlSec],
  );
  // ลบ session ที่หมดอายุไปแล้วทิ้ง (ทำตอน log in ไม่ต้องมี cron)
  await pool.execute('DELETE FROM sessions WHERE expires_at < NOW()');
  setCookie(reply, SESSION_COOKIE, token, ttlSec);
}

/**
 * หาพนักงานจาก cookie session
 * พนักงานที่เปลี่ยนเป็นออกแล้ว (INACTIVE) จะใช้ session เดิมไม่ได้ทันที
 */
export async function findSessionUser(req: FastifyRequest): Promise<SessionUser | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT e.id, e.employee_code, e.first_name, e.last_name, e.department,
            e.line_display_name, e.line_picture_url
     FROM sessions s
     JOIN employees e ON e.id = s.employee_id
     WHERE s.token_hash = ? AND s.expires_at > NOW() AND e.status = 'ACTIVE'`,
    [hashToken(token)],
  );
  return (rows[0] as SessionUser | undefined) ?? null;
}

/** ลบ session ปัจจุบัน (log out) */
export async function endSession(req: FastifyRequest, reply: FastifyReply) {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) {
    await pool.execute('DELETE FROM sessions WHERE token_hash = ?', [hashToken(token)]);
  }
  clearCookie(reply, SESSION_COOKIE);
}

/** ลบทุก session ของพนักงาน (เช่น ตอนยกเลิกการผูก LINE) */
export async function endAllSessions(employeeId: number) {
  const [res] = await pool.execute<ResultSetHeader>(
    'DELETE FROM sessions WHERE employee_id = ?',
    [employeeId],
  );
  return res.affectedRows;
}

/* --------------------------------- phone -------------------------------- */

/**
 * เบอร์โทรเหลือแต่ตัวเลข และแปลง +66 เป็น 0 ให้เทียบกันได้
 * "081-234-5678", "081 234 5678", "+66812345678" → "0812345678"
 */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.startsWith('66') && digits.length === 11 ? `0${digits.slice(2)}` : digits;
}
