// error ที่ตั้งใจส่งกลับให้ client: โยนจากที่ไหนก็ได้ใน route
// error handler ใน server.ts จะส่ง { message } พร้อม status code นี้กลับไป
export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

export const badRequest = (message: string) => new HttpError(400, message);
export const notFound = (message: string) => new HttpError(404, message);
export const conflict = (message: string) => new HttpError(409, message);

// รหัส error ของ MySQL ที่ใช้บ่อย
export const DB_ERR = {
  DUPLICATE: 'ER_DUP_ENTRY',
  // ลบแถวที่มีตารางอื่นอ้างถึงอยู่
  REFERENCED: 'ER_ROW_IS_REFERENCED_2',
  // อ้างถึง id ที่ไม่มีอยู่จริง
  MISSING_REF: 'ER_NO_REFERENCED_ROW_2',
} as const;

const dbErrorCode = (err: unknown) => (err as { code?: unknown } | null)?.code;

/**
 * แปลง error จาก MySQL เป็นข้อความที่ผู้ใช้อ่านเข้าใจ (409/400)
 * ถ้าไม่ตรงกับรายการที่กำหนดจะโยน error เดิมต่อ (กลายเป็น 500 แบบไม่เปิดเผยรายละเอียด)
 */
export function rethrowDbError(
  err: unknown,
  messages: Partial<Record<(typeof DB_ERR)[keyof typeof DB_ERR], string>>,
): never {
  const code = dbErrorCode(err);
  const message = messages[code as keyof typeof messages];
  if (message) {
    throw code === DB_ERR.MISSING_REF ? badRequest(message) : conflict(message);
  }
  throw err;
}
