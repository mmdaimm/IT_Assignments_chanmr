/** ชื่อเอกสารตามประเภทคำขอ (ใช้ในข้อความที่แสดงผู้ใช้) */
const DOC_NAME: Record<string, string> = {
  WITHDRAW: 'ใบเบิก',
  UPGRADE: 'ใบอัพเกรด',
  BORROW: 'ใบยืม',
  RETURN: 'ใบคืน',
  TRANSFER: 'ใบโอนย้าย',
  REPAIR: 'ใบแจ้งซ่อม',
};
export const docName = (requestType: string) => DOC_NAME[requestType] ?? 'ใบขอ';
