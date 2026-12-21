/** วันนี้ในรูปแบบ YYYY-MM-DD ตามเวลาเครื่องผู้ใช้ (ใช้กับ input type="date" และ API) */
export const today = () => new Date().toLocaleDateString("en-CA");

/** วันที่ห่างจากวันนี้ n วัน (YYYY-MM-DD) */
export const dayFromToday = (n: number) =>
  new Date(Date.now() + n * 86_400_000).toLocaleDateString("en-CA");

/** ข้อความ error ที่แสดงให้ผู้ใช้ได้ (API ส่งข้อความภาษาไทยมาใน Error.message) */
export const errorMessage = (err: unknown, fallback: string) =>
  err instanceof Error ? err.message : fallback;

/** ข้อความว่าง/ช่องว่างล้วน = null (ใช้ตอนส่งค่าช่องที่ไม่บังคับไป API) */
export const nullIfBlank = (v: string) => v.trim() || null;
