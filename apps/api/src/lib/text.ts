import { badRequest } from './http';

// ช่องว่างและอักขระที่มองไม่เห็น (zero-width) ที่หัวท้าย ซึ่ง trim() ตัดให้ไม่หมด
const EDGE = /^[\s\u200b-\u200d\u2060\ufeff]+|[\s\u200b-\u200d\u2060\ufeff]+$/g;

/** ตัดช่องว่างหัวท้าย รวมอักขระที่มองไม่เห็น */
export const stripText = (value: string) => value.replace(EDGE, '');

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
      const clean = stripText(value);
      if (clean) return [key, clean];
      if (required[key]) throw badRequest(`กรุณากรอก${required[key]}`);
      return [key, null];
    }),
  ) as T;
}
