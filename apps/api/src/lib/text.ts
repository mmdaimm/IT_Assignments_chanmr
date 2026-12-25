import { badRequest } from './http';

// ช่องว่างและอักขระที่มองไม่เห็น (zero-width) ที่หัวท้าย ซึ่ง trim() ตัดให้ไม่หมด
const EDGE = /^[\s\u200b-\u200d\u2060\ufeff]+|[\s\u200b-\u200d\u2060\ufeff]+$/g;

// อักษรควบคุม (ยกเว้น tab/ขึ้นบรรทัดใหม่) และอักษรกลับทิศ ที่ใช้ทำข้อความหลอกตาได้
// เช่น U+202E ทำให้ชื่อแสดงกลับด้าน หรือ NUL ที่ทำให้ข้อความถูกตัดในบางโปรแกรม
const HIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;
// ขึ้นบรรทัดใหม่/tab ในช่องบรรทัดเดียว (ชื่อ รหัส เบอร์) = ช่องว่างหนึ่งตัว
const LINE_BREAKS = /[\t\r\n\u2028\u2029]+/g;

/** ตัดช่องว่างหัวท้าย รวมอักขระที่มองไม่เห็น และอักษรควบคุม/กลับทิศ */
export const stripText = (value: string) => value.replace(HIDDEN, '').replace(EDGE, '');

/** ข้อความบรรทัดเดียว: ตัดเหมือน stripText และแปลงการขึ้นบรรทัดใหม่เป็นช่องว่าง */
export const singleLine = (value: string) => stripText(value.replace(LINE_BREAKS, ' '));

/**
 * ช่องที่ต้องเป็นบรรทัดเดียว (แสดงในใบพิมพ์ ตาราง แจ้งเตือน และข้อความ LINE)
 * ขึ้นบรรทัดใหม่ในช่องพวกนี้ใช้ทำข้อความหลอก เช่น ชื่อที่มีบรรทัด "[อนุมัติแล้ว]" ต่อท้าย
 */
const SINGLE_LINE_KEYS = new Set([
  'first_name',
  'last_name',
  'employee_code',
  'phone',
  'email',
  'location',
  'department',
  'position',
  'requester_name',
  'device_name',
  'device_type',
  'serial_number',
  'model',
  'brand',
  'asset_code',
  'teamview_id',
  'receipt_device_name',
  'site_location',
  'site_spot',
  'site_requester',
  'value',
]);

/**
 * ล้างข้อความทุกช่องใน body (ทุก route ก่อนตรวจ schema): ตัดอักษรควบคุม/กลับทิศ
 * และช่องบรรทัดเดียวแปลงการขึ้นบรรทัดใหม่เป็นช่องว่าง (ยังไม่ตัดช่องว่างหัวท้าย ให้แต่ละ route ทำเอง)
 */
export function sanitizeBody(value: unknown, key = ''): unknown {
  if (typeof value === 'string') {
    const v = value.replace(HIDDEN, '');
    return SINGLE_LINE_KEYS.has(key) ? v.replace(LINE_BREAKS, ' ') : v;
  }
  if (Array.isArray(value)) return value.map((x) => sanitizeBody(x, key));
  if (value && typeof value === 'object') {
    for (const k of Object.keys(value)) {
      (value as Record<string, unknown>)[k] = sanitizeBody((value as Record<string, unknown>)[k], k);
    }
  }
  return value;
}

/** เหตุผลที่บังคับกรอก (กรอกแต่ช่องว่าง = ไม่ได้กรอก) */
export const requireReason = (value: string) => {
  const reason = stripText(value);
  if (!reason) throw badRequest('กรุณาระบุเหตุผล');
  return reason;
};

/**
 * ตัดช่องว่างหัวท้ายของทุกช่องที่เป็นข้อความก่อนบันทึก
 * - ช่องบังคับ (required: ชื่อช่อง → คำที่แสดงใน error) เหลือว่าง = 400
 * - ช่องอื่นเหลือว่าง = null
 */
export function cleanBody<T extends Record<string, unknown>>(
  body: T,
  required: Record<string, string>,
): T {
  return Object.fromEntries(
    Object.entries(body).map(([key, value]) => {
      if (typeof value !== 'string') return [key, value];
      const clean = SINGLE_LINE_KEYS.has(key) ? singleLine(value) : stripText(value);
      if (clean) return [key, clean];
      if (required[key]) throw badRequest(`กรุณากรอก${required[key]}`);
      return [key, null];
    }),
  ) as T;
}
