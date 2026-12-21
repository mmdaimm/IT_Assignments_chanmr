import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/* ========================================================================== */
/* เข้ารหัสข้อมูลส่วนตัวก่อนเก็บลง DB/ดิสก์ (AES-256-GCM)                            */
/* DB หรือไฟล์แนบถูกขโมยไปโดยไม่ได้กุญแจ = อ่านไม่ออก และถูกแก้ไข = ถอดไม่ผ่าน            */
/*                                                                            */
/* DATA_ENCRYPTION_KEY       กุญแจที่ใช้อยู่ (openssl rand -base64 32)                 */
/* DATA_ENCRYPTION_OLD_KEYS  กุญแจเก่าคั่นด้วย , ใช้ตอนเปลี่ยนกุญแจเท่านั้น                 */
/* เปลี่ยนกุญแจ: ย้ายกุญแจเดิมไป OLD_KEYS ใส่กุญแจใหม่ แล้ว restart API                  */
/*   API เข้ารหัสข้อมูลเดิมใหม่ให้เอง (lib/encrypt-existing.ts) เสร็จแล้วลบ OLD_KEYS ได้     */
/* กุญแจหาย = ข้อมูลที่เข้ารหัสกู้ไม่ได้ ต้องเก็บสำเนาไว้นอก server แยกจากไฟล์สำรอง DB         */
/* ========================================================================== */

/** คอลัมน์ที่เข้ารหัส: insertRow/updateRow เข้ารหัสให้เอง ตอนอ่านต้องผ่าน decryptRow */
export const ENCRYPTED_COLUMNS: Record<string, readonly string[]> = {
  employees: ['phone'],
  devices: ['teamview_id', 'notes'],
  device_requests: ['phone'],
};

type Key = { id: string; key: Buffer };

function parseKey(name: string, value: string): Key {
  const key = Buffer.from(value.trim(), 'base64');
  if (key.length !== 32) {
    throw new Error(`${name} ต้องเป็นกุญแจ 32 ไบต์แบบ base64 (สร้างด้วย: openssl rand -base64 32)`);
  }
  // ชื่อกุญแจ ใส่ไว้หน้าข้อมูลเพื่อรู้ว่าใช้กุญแจไหน คำนวณย้อนเป็นกุญแจไม่ได้
  return { id: createHash('sha256').update('mrm-key-id').update(key).digest('hex').slice(0, 8), key };
}

const active = process.env.DATA_ENCRYPTION_KEY?.trim()
  ? parseKey('DATA_ENCRYPTION_KEY', process.env.DATA_ENCRYPTION_KEY)
  : null;
const old = (process.env.DATA_ENCRYPTION_OLD_KEYS ?? '')
  .split(',')
  .filter((v) => v.trim())
  .map((v) => parseKey('DATA_ENCRYPTION_OLD_KEYS', v));

if (!active && (process.env.NODE_ENV === 'production' || old.length > 0)) {
  throw new Error('ต้องตั้ง DATA_ENCRYPTION_KEY (สร้างด้วย: openssl rand -base64 32)');
}

const keys = new Map([...old, ...(active ? [active] : [])].map((k) => [k.id, k.key]));

/** ชื่อกุญแจที่ใช้เข้ารหัสอยู่ (null = ไม่ได้ตั้งกุญแจ เก็บแบบไม่เข้ารหัส ใช้ตอนพัฒนาเท่านั้น) */
export const activeKeyId = active?.id ?? null;
export const hasKey = (id: string) => keys.has(id);

const IV = 12;
const TAG = 16;

// context (AAD) ผูกข้อมูลกับที่เก็บ ย้ายข้อความที่เข้ารหัสไปใส่คอลัมน์/ไฟล์อื่นแล้วถอดไม่ผ่าน
function seal(plain: Buffer, { key }: Key, context: string) {
  const iv = randomBytes(IV);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

function open(sealed: Buffer, keyId: string, context: string) {
  const key = keys.get(keyId);
  if (!key) throw new Error(`ไม่มีกุญแจ ${keyId} สำหรับถอดรหัส ${context}`);
  if (sealed.length < IV + TAG) throw new Error(`ข้อมูลที่เข้ารหัสไม่ครบ ${context}`);
  const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, IV), { authTagLength: TAG });
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(sealed.subarray(IV, IV + TAG));
  return Buffer.concat([decipher.update(sealed.subarray(IV + TAG)), decipher.final()]);
}

/* ------------------------------ ข้อความใน DB ------------------------------ */

/** enc:v1:<ชื่อกุญแจ>:<base64url> */
export const TEXT_PREFIX = 'enc:v1:';
const TEXT_PATTERN = /^enc:v1:([0-9a-f]{8}):([A-Za-z0-9_-]+)$/;

export function encryptText(value: string, column: string) {
  if (!active) return value;
  return `${TEXT_PREFIX}${active.id}:${seal(Buffer.from(value, 'utf8'), active, column).toString('base64url')}`;
}

/** ค่าที่ยังไม่ได้เข้ารหัส (ข้อมูลเดิม) คืนตามเดิม */
export function decryptText(value: string, column: string) {
  const m = TEXT_PATTERN.exec(value);
  return m ? open(Buffer.from(m[2], 'base64url'), m[1], column).toString('utf8') : value;
}

const mapColumns = <T extends Record<string, unknown>>(
  table: string,
  row: T,
  fn: (value: string, column: string) => string | null,
): T => {
  const cols = (ENCRYPTED_COLUMNS[table] ?? []).filter((c) => typeof row[c] === 'string');
  if (cols.length === 0) return row;
  return {
    ...row,
    ...Object.fromEntries(cols.map((c) => [c, fn(row[c] as string, `${table}.${c}`)])),
  };
};

/** เข้ารหัสช่องที่ต้องเข้ารหัสของตารางนี้ก่อนบันทึก */
export const encryptRow = <T extends Record<string, unknown>>(table: string, row: T) =>
  mapColumns(table, row, encryptText);

/**
 * ถอดรหัสช่องที่มาจากตารางนี้ (ชื่อช่องในผลลัพธ์ต้องตรงกับชื่อคอลัมน์)
 * ช่องที่ข้อมูลเสียหรือถูกแก้ไขใน DB ได้ null และเขียน log ไม่ให้แถวเดียวทำให้ทั้งรายการเปิดไม่ได้
 * (กุญแจผิดทั้งชุดถูกตรวจตั้งแต่ API เริ่ม ดู lib/encrypt-existing.ts)
 */
export const decryptRow = <T extends Record<string, unknown>>(table: string, row: T): T =>
  mapColumns(table, row, (value, column) => {
    try {
      return decryptText(value, column);
    } catch {
      console.error(`ถอดรหัส ${column} ไม่ได้ (id ${String(row.id ?? '-')}) ข้อมูลอาจเสียหรือถูกแก้ไข`);
      return null;
    }
  });

/* ------------------------------ ไฟล์เอกสาร ------------------------------- */

// หัวไฟล์: MRMENC1: + ชื่อกุญแจ 8 ตัว ตามด้วย iv + tag + เนื้อไฟล์
const FILE_MAGIC = Buffer.from('MRMENC1:');
export const FILE_HEADER = FILE_MAGIC.length + 8;

/** ชื่อกุญแจของไฟล์ (null = ยังไม่ได้เข้ารหัส) */
export const fileKeyId = (head: Buffer) =>
  head.length >= FILE_HEADER && head.subarray(0, FILE_MAGIC.length).equals(FILE_MAGIC)
    ? head.toString('latin1', FILE_MAGIC.length, FILE_HEADER)
    : null;

export function encryptFile(data: Buffer, fileName: string) {
  if (!active) return data;
  return Buffer.concat([FILE_MAGIC, Buffer.from(active.id), seal(data, active, `file:${fileName}`)]);
}

export function decryptFile(data: Buffer, fileName: string) {
  const id = fileKeyId(data);
  return id ? open(data.subarray(FILE_HEADER), id, `file:${fileName}`) : data;
}
