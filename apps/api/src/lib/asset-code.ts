import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { pool } from '../db';
import { badRequest } from './http';

/* ========================================================================== */
/* รหัสทรัพย์สินของอุปกรณ์ (ติดบนสติกเกอร์ QR) เช่น NB-0001                         */
/* - ไม่กรอก = สร้างให้: ตัวย่อตามประเภท + เลขรันต่อจากรหัสสูงสุดของตัวย่อนั้น          */
/* - กรอกเองได้ (เช่น บริษัทมีรหัสบัญชีอยู่แล้ว) อยู่ใน URL ของ QR จึงรับเฉพาะตัวอักษรที่ใช้ใน URL ได้ */
/* ========================================================================== */

export const ASSET_CODE_PATTERN = '^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$';

// ตัวย่อของประเภทเริ่มต้น (ประเภทที่เพิ่มในหน้าตั้งค่าใช้ตัวอักษรต้นของแต่ละคำ)
const PREFIX: Record<string, string> = {
  'notebook': 'NB',
  'notebook owner': 'NBO',
  'computer pc': 'PC',
  'computer set': 'CS',
  'monitor': 'MN',
  'mobile': 'MB',
  'tablet': 'TB',
  'router': 'RT',
  'conference': 'CF',
  'drone': 'DR',
  'printer': 'PR',
  'software': 'SW',
};

/** ตัวย่อของประเภท: ตามรายการ หรือตัวอักษรต้นของแต่ละคำ (ภาษาไทย/อื่น ๆ = IT) */
export function assetPrefix(deviceType: string) {
  const type = deviceType.trim().toLowerCase();
  if (PREFIX[type]) return PREFIX[type];
  const words = type.match(/[a-z0-9]+/g) ?? [];
  const prefix = (words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] ?? '').slice(0, 2))
    .toUpperCase()
    .slice(0, 4);
  return prefix || 'IT';
}

/**
 * รหัสถัดไปของตัวย่อนี้ (ต้องเรียกภายใน withAssetCodeLock กันสองคนได้เลขเดียวกัน)
 * = เลขที่มากกว่าทั้งเลขสูงสุดที่เครื่องในระบบใช้อยู่ และเลขล่าสุดที่เคยออก (รวมเครื่องที่ลบไปแล้ว)
 */
export async function nextAssetCode(conn: PoolConnection, deviceType: string) {
  const prefix = assetPrefix(deviceType);
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT GREATEST(
              COALESCE((SELECT MAX(CAST(SUBSTRING(asset_code, ?) AS UNSIGNED)) FROM devices WHERE asset_code REGEXP ?), 0),
              COALESCE((SELECT last_no FROM asset_code_counters WHERE prefix = ?), 0)) AS n`,
    [prefix.length + 2, `^${prefix}-[0-9]+$`, prefix],
  );
  const next = Number(rows[0].n) + 1;
  // จำเลขที่ออกไว้ (ถ้าบันทึกเครื่องไม่สำเร็จ transaction จะย้อนค่านี้กลับด้วย)
  await conn.query(
    'INSERT INTO asset_code_counters (prefix, last_no) VALUES (?, ?) ON DUPLICATE KEY UPDATE last_no = GREATEST(last_no, VALUES(last_no))',
    [prefix, next],
  );
  return `${prefix}-${String(next).padStart(4, '0')}`;
}

/**
 * transaction ที่ถือล็อกการออกรหัสไว้จน commit (ล็อกระดับ connection ของ MySQL)
 * ไม่ใช้ SELECT ... FOR UPDATE เพราะ gap lock ของสองคนที่เพิ่มพร้อมกันทำให้ deadlock
 */
export async function withAssetCodeLock<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection();
  try {
    const [lock] = await conn.query<RowDataPacket[]>("SELECT GET_LOCK('mrm_asset_code', 15) AS ok");
    if (lock[0].ok !== 1) throw badRequest('ระบบกำลังเพิ่มอุปกรณ์อื่นอยู่ กรุณาลองใหม่อีกครั้ง');
    try {
      await conn.beginTransaction();
      const result = await fn(conn);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      await conn.query("SELECT RELEASE_LOCK('mrm_asset_code')");
    }
  } finally {
    conn.release();
  }
}

/** error ซ้ำจาก MySQL เป็นของรหัสทรัพย์สิน (ไม่ใช่ Serial) */
export const isAssetCodeDuplicate = (err: unknown) =>
  String((err as { sqlMessage?: string } | null)?.sqlMessage ?? '').includes('asset_code');

/** จำเลขของรหัสที่เลิกใช้ (เช่น ลบเครื่อง) ไม่ให้ออกเลขนี้ซ้ำ · รหัสที่ไม่ใช่รูปแบบ ตัวย่อ-เลข ไม่ต้องจำ */
export async function rememberAssetCode(code: string | null | undefined) {
  const m = /^([A-Z0-9]{1,10})-([0-9]{1,9})$/.exec(String(code ?? '').toUpperCase());
  if (!m) return;
  await pool.query(
    'INSERT INTO asset_code_counters (prefix, last_no) VALUES (?, ?) ON DUPLICATE KEY UPDATE last_no = GREATEST(last_no, VALUES(last_no))',
    [m[1], Number(m[2])],
  );
}
