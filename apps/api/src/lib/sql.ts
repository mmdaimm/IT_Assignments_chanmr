import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../db';
import { encryptRow } from './crypto';
import { badRequest } from './http';

type Body = Record<string, unknown>;
type Queryable = Pick<PoolConnection, 'execute' | 'query'>;

// ชื่อคอลัมน์ใน SQL มาจาก allowed (กำหนดในโค้ด) เท่านั้น ไม่เคยมาจาก key ที่ client ส่งมา
const pick = (body: Body, allowed: readonly string[]) =>
  allowed.filter((k) => body[k] !== undefined);

/** INSERT เฉพาะคอลัมน์ที่อยู่ใน allowed และมีค่าใน body คืน id ใหม่ (เข้ารหัสช่องที่ต้องเข้ารหัสให้เอง) */
export async function insertRow(
  table: string,
  body: Body,
  allowed: readonly string[],
  db: Queryable = pool,
): Promise<number> {
  const cols = pick(body, allowed);
  const row = encryptRow(table, body);
  const [result] = await db.execute<ResultSetHeader>(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    cols.map((k) => row[k] as string | number | null),
  );
  return result.insertId;
}

/** UPDATE เฉพาะคอลัมน์ที่อยู่ใน allowed และมีค่าใน body คืนจำนวนแถวที่เจอ (0 = ไม่พบ id) */
export async function updateRow(
  table: string,
  id: number,
  body: Body,
  allowed: readonly string[],
  db: Queryable = pool,
): Promise<number> {
  const cols = pick(body, allowed);
  // Fastify ตัดช่องที่ไม่รู้จักทิ้งก่อนถึงตรงนี้ จึงอาจเหลือ body ว่างได้
  if (cols.length === 0) throw badRequest('ไม่มีข้อมูลที่จะแก้ไข');
  const row = encryptRow(table, body);
  const [result] = await db.execute<ResultSetHeader>(
    `UPDATE ${table} SET ${cols.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`,
    [...cols.map((k) => row[k] as string | number | null), id],
  );
  return result.affectedRows;
}

/** นับแถวด้วย SQL ที่คืนคอลัมน์ชื่อ n */
export async function count(sql: string, params: unknown[], db: Queryable = pool) {
  const [rows] = await db.query<RowDataPacket[]>(sql, params);
  return Number(rows[0]?.n ?? 0);
}

/**
 * รันหลายคำสั่งใน transaction เดียว: สำเร็จ = commit, โยน error = rollback
 * ทุกคำสั่งข้างในต้องใช้ conn ที่ส่งให้ (ไม่ใช่ pool) ไม่งั้น rollback จะไม่มีผล
 */
export async function withTransaction<T>(
  fn: (conn: PoolConnection) => Promise<T>,
): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
