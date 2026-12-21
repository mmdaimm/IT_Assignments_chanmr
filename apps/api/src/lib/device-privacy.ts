import type { RowDataPacket } from 'mysql2';
import { canManage, type SessionUser } from './auth';

/**
 * ซ่อนข้อมูลภายในของอุปกรณ์จากแผนกอื่น เห็นได้เฉพาะแผนก IT: TeamViewer ID และหมายเหตุ (คอลัมน์ notes)
 * ของเครื่องที่ตัวเองถืออยู่ดูได้ที่ GET /profile
 * เครื่องที่ไม่มียี่ห้อ/รุ่น/serial ใช้ TeamViewer ID เป็นชื่ออัตโนมัติ จึงต้องซ่อนชื่อนั้นด้วย
 */
export function hideDeviceInternal<T extends RowDataPacket>(row: T, user: SessionUser | null) {
  if (canManage(user)) return row;
  return {
    ...row,
    teamview_id: null,
    ...('notes' in row && { notes: null }),
    ...(row.teamview_id && row.device_name === row.teamview_id && { device_name: null }),
  };
}
