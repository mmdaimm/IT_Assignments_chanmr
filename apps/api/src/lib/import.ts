import type { PoolConnection } from 'mysql2/promise';
import { DB_ERR, HttpError } from './http';
import { createBody } from './schema';
import { withTransaction } from './sql';
import { cleanBody } from './text';

/* นำเข้าหลายแถวในครั้งเดียว (หน้าเว็บอ่าน Excel และแสดงผลตรวจให้ผู้ใช้ดูก่อนแล้ว) */

/** จำนวนแถวสูงสุดต่อครั้ง (ตรงกับ apps/web/lib/import.ts) */
const IMPORT_MAX = 2000;

type Row = Record<string, string | null>;

/** ตัวเลือกของ route นำเข้า: body = { rows: [...] } แต่ละแถวใช้ schema เดียวกับการเพิ่มทีละรายการ */
export const importRoute = (properties: Record<string, unknown>, required: readonly string[]) => ({
  bodyLimit: 10 * 1024 * 1024,
  schema: {
    body: createBody(
      {
        rows: {
          type: 'array',
          minItems: 1,
          maxItems: IMPORT_MAX,
          items: createBody(properties, required),
        },
      },
      ['rows'],
    ),
  },
});

/**
 * เพิ่มทุกแถวใน transaction เดียว: แถวไหนผิด = ไม่บันทึกเลย
 * ค่าที่ห้ามซ้ำ (รหัสพนักงาน/Serial/รหัสทรัพย์สิน) มีอยู่แล้ว = ข้ามแถวนั้น ไม่ทับข้อมูลเดิม
 * insert = เพิ่มหนึ่งแถว (ต้องใช้ conn ที่ส่งให้), transaction = ใช้แทน withTransaction ได้ (เช่น ต้องถือล็อก)
 */
export async function importRows<R extends Row>(
  rows: R[],
  required: Record<string, string>,
  insert: (conn: PoolConnection, row: R) => Promise<unknown>,
  transaction: <T>(fn: (conn: PoolConnection) => Promise<T>) => Promise<T> = withTransaction,
) {
  return transaction(async (conn) => {
    let created = 0;
    let skipped = 0;
    for (const [i, row] of rows.entries()) {
      // แถวที่ซ้ำ: ย้อนเฉพาะแถวนั้น ไม่ให้ค้างครึ่งทาง (MySQL ย้อนคำสั่งที่ error เองอยู่แล้ว)
      await conn.query('SAVEPOINT import_row');
      try {
        await insert(conn, cleanBody(row, required));
        created += 1;
      } catch (err) {
        if ((err as { code?: string }).code === DB_ERR.DUPLICATE) {
          await conn.query('ROLLBACK TO SAVEPOINT import_row');
          skipped += 1;
        } else if (err instanceof HttpError) {
          throw new HttpError(err.statusCode, `รายการที่ ${i + 1}: ${err.message}`);
        } else {
          throw err;
        }
      }
    }
    return { created, skipped };
  });
}
