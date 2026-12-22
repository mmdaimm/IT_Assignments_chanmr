/**
 * ที่อยู่เว็บจริง (เช่น https://it.chanmr.com) ที่ใส่ใน QR ของสติกเกอร์ อ่านจาก PUBLIC_URL ตอนรัน (ฝั่ง server)
 * ไม่ตั้ง/ค่าผิด = null (หน้าเว็บใช้ที่อยู่ที่เปิดอยู่แทน)
 */
export function publicUrl() {
  const raw = process.env.PUBLIC_URL?.split(",")[0]?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}
