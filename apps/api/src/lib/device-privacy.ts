import type { RowDataPacket } from 'mysql2';
import { canManage, type SessionUser } from './auth';

/**
 * ซ่อนข้อมูลภายในของอุปกรณ์จากแผนกอื่น เห็นได้เฉพาะแผนก IT: TeamViewer ID และหมายเหตุ (คอลัมน์ notes)
 * ของเครื่องที่ตัวเองถืออยู่ดูได้ที่ GET /profile
 * คอมประกอบที่ใช้เลข TeamViewer เป็นชื่อ: ชื่อยังแสดงให้ทุกแผนก (ผู้ใช้เลือกให้ทุกคนเห็น) ซ่อนแค่ช่อง teamview_id
 */
export function hideDeviceInternal<T extends RowDataPacket>(row: T, user: SessionUser | null) {
  if (canManage(user)) return row;
  return {
    ...row,
    teamview_id: null,
    ...('notes' in row && { notes: null }),
  };
}
