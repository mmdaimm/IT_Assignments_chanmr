// ชิ้นส่วน JSON schema ที่ใช้ซ้ำทุก route

export const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1 } },
} as const;

export const DATE_PATTERN = '^\\d{4}-\\d{2}-\\d{2}$';

/** ข้อความบังคับกรอก (ความยาวตามคอลัมน์ใน DB) */
export const text = (maxLength: number) =>
  ({ type: 'string', minLength: 1, maxLength }) as const;

/** ข้อความที่เว้นว่างได้ (null) */
export const nullableText = (maxLength?: number) =>
  ({ type: ['string', 'null'], ...(maxLength && { maxLength }) }) as const;

/** วันที่ YYYY-MM-DD */
export const date = { type: 'string', pattern: DATE_PATTERN } as const;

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
