/* ========================================================================== */
/* รูปแบบเบอร์โทรและอีเมลของพนักงาน (ตรงกับ apps/api/src/lib/contact.ts)             */
/* ========================================================================== */

/**
 * เบอร์โทรเหลือแต่ตัวเลข และแปลง +66 เป็น 0 ให้เทียบกันได้
 * "081-234-5678", "081 234 5678", "+66812345678" → "0812345678"
 */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("66") && digits.length === 11 ? `0${digits.slice(2)}` : digits;
}

/** เบอร์ไทย 9–10 หลักขึ้นต้นด้วย 0 คั่นด้วยช่องว่าง - . ( ) ได้ หรือขึ้นต้นด้วย +66 */
export const isValidPhone = (phone: string) =>
  /^[0-9+\-\s().]+$/.test(phone) && /^0\d{8,9}$/.test(normalizePhone(phone));

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const PHONE_FORMAT_MSG = "เบอร์โทรต้องเป็นเบอร์ไทย 9–10 หลัก ขึ้นต้นด้วย 0";
export const EMAIL_FORMAT_MSG = "รูปแบบอีเมลไม่ถูกต้อง";
