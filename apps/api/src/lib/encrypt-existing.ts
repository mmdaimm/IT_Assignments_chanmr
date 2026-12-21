import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyBaseLogger } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../db';
import { withTransaction } from './sql';
import {
  ENCRYPTED_COLUMNS,
  FILE_HEADER,
  TEXT_PREFIX,
  activeKeyId,
  decryptFile,
  decryptText,
  encryptFile,
  encryptText,
  fileKeyId,
  hasKey,
} from './crypto';
import { REQUEST_UPLOAD_DIR } from './uploads';

/* ========================================================================== */
/* ตอน API เริ่ม: เข้ารหัสข้อมูลเดิมที่ยังไม่ได้เข้ารหัส หรือเข้ารหัสด้วยกุญแจเก่า                */
/* ตรวจกุญแจให้ครบก่อนแก้ข้อมูล: มีข้อมูลที่ไม่มีกุญแจถอด = หยุด API ไม่แตะข้อมูลเลย            */
/* ทำซ้ำได้ หยุดกลางคันแล้วเริ่มใหม่จะทำต่อจากที่เหลือ                                     */
/* ========================================================================== */

const BATCH = 500;

const tables = Object.entries(ENCRYPTED_COLUMNS).flatMap(([table, columns]) =>
  columns.map((column) => ({ table, column })),
);

async function readHead(file: string) {
  const handle = await fs.open(file, 'r');
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(FILE_HEADER), 0, FILE_HEADER, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

async function listFiles() {
  const names = await fs.readdir(REQUEST_UPLOAD_DIR);
  const files: { name: string; keyId: string | null }[] = [];
  for (const name of names) {
    const full = path.join(REQUEST_UPLOAD_DIR, name);
    // ไฟล์ชั่วคราวที่ค้างจากการเข้ารหัสที่หยุดกลางคัน (ต้นฉบับยังอยู่)
    if (name.endsWith('.enc-tmp')) await fs.rm(full, { force: true });
    else if ((await fs.stat(full)).isFile()) files.push({ name, keyId: fileKeyId(await readHead(full)) });
  }
  return files;
}

async function assertKeysAvailable(files: { keyId: string | null }[]) {
  const used = new Set(files.flatMap((f) => (f.keyId ? [f.keyId] : [])));
  for (const { table, column } of tables) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT DISTINCT SUBSTRING(${column}, ?, 8) AS id FROM ${table} WHERE ${column} LIKE ?`,
      [TEXT_PREFIX.length + 1, `${TEXT_PREFIX}%`],
    );
    for (const r of rows) used.add(String(r.id));
  }
  const missing = [...used].filter((id) => !hasKey(id));
  if (missing.length > 0) {
    throw new Error(
      `มีข้อมูลที่เข้ารหัสด้วยกุญแจ ${missing.join(', ')} แต่ไม่ได้ตั้งกุญแจนี้ ตรวจ DATA_ENCRYPTION_KEY / DATA_ENCRYPTION_OLD_KEYS`,
    );
  }
}

async function encryptColumn(table: string, column: string, log: FastifyBaseLogger) {
  let done = 0;
  let lastId = 0;
  for (;;) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, ${column} AS value FROM ${table}
        WHERE id > ? AND ${column} IS NOT NULL AND ${column} NOT LIKE ? ORDER BY id LIMIT ${BATCH}`,
      [lastId, `${TEXT_PREFIX}${activeKeyId}:%`],
    );
    // ทั้งชุดใน transaction เดียว (เร็วกว่าบันทึกทีละแถวมาก)
    done += await withTransaction(async (conn) => {
      let changed = 0;
      for (const r of rows) {
        lastId = r.id;
        const context = `${table}.${column}`;
        let plain: string;
        try {
          plain = decryptText(r.value, context);
        } catch {
          // ข้อมูลเสียอยู่แล้ว: ข้ามไว้ ไม่ให้แถวเดียวทำให้ API เปิดไม่ได้ (ต้องเก็บกุญแจเก่าไว้จนกว่าจะแก้แถวนี้)
          log.error(`ถอดรหัส ${context} id ${r.id} ไม่ได้ ข้ามแถวนี้`);
          continue;
        }
        // เทียบค่าเดิม กันทับค่าที่เพิ่งถูกแก้ และไม่เปลี่ยนเวลาแก้ไขล่าสุดของข้อมูล
        const keepTime = table === 'device_requests' ? '' : ', updated_at = updated_at';
        const [res] = await conn.execute<ResultSetHeader>(
          `UPDATE ${table} SET ${column} = ?${keepTime} WHERE id = ? AND BINARY ${column} = BINARY ?`,
          [encryptText(plain, context), r.id, r.value],
        );
        changed += res.affectedRows;
      }
      return changed;
    });
    if (rows.length < BATCH) return done;
  }
}

async function encryptOldFile(name: string) {
  const full = path.join(REQUEST_UPLOAD_DIR, name);
  const plain = decryptFile(await fs.readFile(full), name);
  const sealed = encryptFile(plain, name);
  if (!decryptFile(sealed, name).equals(plain)) throw new Error(`ตรวจไฟล์ที่เข้ารหัสไม่ผ่าน: ${name}`);
  // เขียนไฟล์ใหม่ให้ครบก่อนแล้วค่อยสลับชื่อ ไฟดับกลางคันไฟล์เดิมไม่เสีย
  const tmp = `${full}.enc-tmp`;
  await fs.writeFile(tmp, sealed);
  await fs.rename(tmp, full);
}

export async function encryptExisting(log: FastifyBaseLogger) {
  try {
    await pool.query('SELECT 1');
  } catch {
    // DB ยังไม่พร้อม: ทำงานต่อเหมือน migration (ข้อมูลใหม่ยังเข้ารหัสตามปกติ) ข้อมูลเดิมทำตอน restart ครั้งหน้า
    log.error('ต่อ DB ไม่ได้ ยังไม่ได้ตรวจการเข้ารหัสข้อมูลเดิม');
    return;
  }
  const files = await listFiles();
  await assertKeysAvailable(files);
  if (!activeKeyId) {
    log.warn('ไม่ได้ตั้ง DATA_ENCRYPTION_KEY: ข้อมูลส่วนตัวใน DB และไฟล์เอกสารไม่ถูกเข้ารหัส (ใช้ตอนพัฒนาเท่านั้น)');
    return;
  }
  let values = 0;
  for (const { table, column } of tables) values += await encryptColumn(table, column, log);
  const oldFiles = files.filter((f) => f.keyId !== activeKeyId);
  for (const f of oldFiles) {
    try {
      await encryptOldFile(f.name);
    } catch (err) {
      // ไฟล์เดิมไม่ถูกแตะ
      log.error({ err, file: f.name }, 'เข้ารหัสไฟล์เอกสารไม่สำเร็จ ข้ามไฟล์นี้');
    }
  }
  log.info({ values, files: oldFiles.length, keyId: activeKeyId }, 'เข้ารหัสข้อมูลใน DB และไฟล์เอกสาร: เปิด');
}
