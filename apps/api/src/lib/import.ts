import { DB_ERR, HttpError } from './http';
import { createBody } from './schema';
import { insertRow, withTransaction } from './sql';
import { cleanBody } from './text';

/* นำเข้าหลายแถวในครั้งเดียว (หน้าเว็บอ่าน Excel และแสดงผลตรวจให้ผู้ใช้ดูก่อนแล้ว) */

/** จำนวนแถวสูงสุดต่อครั้ง (ตรงกับ apps/web/lib/import.ts) */
const IMPORT_MAX = 2000;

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
 * ค่าที่ห้ามซ้ำ (รหัสพนักงาน/Serial) มีอยู่แล้ว = ข้ามแถวนั้น ไม่ทับข้อมูลเดิม
 */
export async function importRows(
  table: string,
  rows: Record<string, unknown>[],
  columns: readonly string[],
  required: Record<string, string>,
) {
  return withTransaction(async (conn) => {
    let created = 0;
    let skipped = 0;
    for (const [i, row] of rows.entries()) {
      try {
        await insertRow(table, cleanBody(row, required), columns, conn);
        created += 1;
      } catch (err) {
        if ((err as { code?: string }).code === DB_ERR.DUPLICATE) {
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
