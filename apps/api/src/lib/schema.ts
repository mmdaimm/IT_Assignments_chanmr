// ชิ้นส่วน JSON schema ที่ใช้ซ้ำทุก route

// สูงสุดของ INT UNSIGNED
export const ID_MAX = 4_294_967_295;

export const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1, maximum: ID_MAX } },
} as const;

// ปีเริ่มที่ 1000 (ค่าต่ำสุดที่ MySQL DATE รองรับ)
export const DATE_PATTERN = '^[1-9]\\d{3}-\\d{2}-\\d{2}$';

/** ข้อความบังคับกรอก (ความยาวตามคอลัมน์ใน DB) */
export const text = (maxLength: number) =>
  ({ type: 'string', minLength: 1, maxLength }) as const;

/** ข้อความที่เว้นว่างได้ (null) */
export const nullableText = (maxLength?: number) =>
  ({ type: ['string', 'null'], ...(maxLength && { maxLength }) }) as const;

/** วันที่ YYYY-MM-DD ที่มีอยู่จริง (format: date ไม่รับ เช่น 2024-02-31 ไม่งั้น MySQL error กลายเป็น 500) */
export const date = { type: 'string', pattern: DATE_PATTERN, format: 'date' } as const;

/** วันที่ YYYY-MM-DD หรือ null */
export const nullableDate = {
  anyOf: [date, { type: 'null' }],
} as const;

/** schema ของ body สำหรับ POST (สร้างใหม่) */
export const createBody = (
  properties: Record<string, unknown>,
  required: readonly string[],
) => ({
  type: 'object',
  required,
  additionalProperties: false,
  properties,
});

/** schema ของ body สำหรับ PATCH (ส่งมาเฉพาะช่องที่แก้ อย่างน้อย 1 ช่อง) */
export const patchBody = (properties: Record<string, unknown>) => ({
  type: 'object',
  minProperties: 1,
  additionalProperties: false,
  properties,
});
