import type { FastifyReply, FastifyRequest } from 'fastify';
import { flag } from './auth';
import { HttpError } from './http';

/* ========================================================================== */
/* จำกัดจำนวนคำขอ กันการยิงรัวจนระบบช้า ดูดข้อมูลทั้งระบบ หรือสร้างใบขอจำนวนมาก       */
/* - log in แล้ว นับต่อพนักงาน (คนในออฟฟิศใช้ IP เดียวกันจึงไม่กระทบกัน)                */
/* - ยังไม่ log in นับต่อ IP                                                       */
/* นับในหน่วยความจำ restart API = เริ่มนับใหม่                                       */
/* RATE_LIMIT_ENABLED ไม่ได้ตั้ง: production = เปิด, dev = ปิด                        */
/* ========================================================================== */

export const RATE_LIMIT_ENABLED = flag(process.env.RATE_LIMIT_ENABLED);

export type RateLimit = { max: number; windowSec: number };

/** ทุกคำขอรวมรูปอุปกรณ์ (หนึ่งหน้าเรียก API หลายครั้ง จึงเผื่อไว้มาก) */
const ALL: RateLimit = { max: 600, windowSec: 60 };
/** เพิ่ม แก้ไข ลบ อัปโหลด */
const WRITE: RateLimit = { max: 60, windowSec: 60 };
/** ยังไม่ log in (หน้า log in / ผูก LINE) */
const ANONYMOUS: RateLimit = { max: 120, windowSec: 60 };

declare module 'fastify' {
  interface FastifyContextConfig {
    /** จำกัด route นี้เพิ่มจากค่ากลาง (นับต่อพนักงาน) */
    rateLimit?: RateLimit;
  }
}

type Counter = { count: number; resetAt: number };
const counters = new Map<string, Counter>();

// ลบตัวนับที่หมดเวลาแล้ว ไม่ให้หน่วยความจำโตไปเรื่อย ๆ
setInterval(() => {
  const now = Date.now();
  for (const [key, c] of counters) if (c.resetAt <= now) counters.delete(key);
}, 60_000).unref();

/** นับ 1 ครั้ง คืนจำนวนวินาทีที่ต้องรอ (0 = ยังไม่เกิน) */
function hit(key: string, { max, windowSec }: RateLimit) {
  const now = Date.now();
  let c = counters.get(key);
  if (!c || c.resetAt <= now) {
    c = { count: 0, resetAt: now + windowSec * 1000 };
    counters.set(key, c);
  }
  c.count += 1;
  return c.count > max ? Math.ceil((c.resetAt - now) / 1000) : 0;
}

/** เรียกใน onRequest หลังรู้แล้วว่าใคร log in อยู่ เกินกำหนด = 429 */
export function assertRateLimit(req: FastifyRequest, reply: FastifyReply) {
  if (!RATE_LIMIT_ENABLED) return;
  const waits: number[] = [];
  if (req.user) {
    const who = `user:${req.user.id}`;
    waits.push(hit(`${who}:all`, ALL));
    if (req.method !== 'GET' && req.method !== 'HEAD') waits.push(hit(`${who}:write`, WRITE));
    const own = req.routeOptions.config.rateLimit;
    if (own) waits.push(hit(`${who}:${req.method} ${req.routeOptions.url}`, own));
  } else {
    waits.push(hit(`ip:${req.ip}`, ANONYMOUS));
  }
  const wait = Math.max(...waits);
  if (wait === 0) return;
  reply.header('Retry-After', wait);
  const text = wait > 90 ? `${Math.ceil(wait / 60)} นาที` : `${wait} วินาที`;
  throw new HttpError(429, `ส่งคำขอถี่เกินไป กรุณารออีก ${text}แล้วลองใหม่`);
}
