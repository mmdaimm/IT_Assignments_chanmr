/**
 * เปิดระบบ log in ฝั่งหน้าเว็บ (ต้องตรงกับ AUTH_ENABLED ของ API)
 * ค่าถูกฝังตอน build: ไม่ได้ตั้ง NEXT_PUBLIC_AUTH_ENABLED = เปิดเมื่อ build แบบ production (next build)
 * และปิดตอน next dev กันลืมตั้งค่าบน server จริง ปิดบน production ได้ด้วยการตั้งเป็น false ตรง ๆ เท่านั้น
 */
export const AUTH_ENABLED =
  process.env.NEXT_PUBLIC_AUTH_ENABLED === "true" ||
  (process.env.NEXT_PUBLIC_AUTH_ENABLED !== "false" &&
    process.env.NODE_ENV === "production");
