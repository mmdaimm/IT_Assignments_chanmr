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

/**
 * ประเภทอุปกรณ์ (alias ตาราง devices) มีช่องสเปค: CPU/RAM/HDD/VGA ของประเภทที่ไม่มีช่องสเปค
 * (ค่าที่ค้างจากตอนเป็นประเภทอื่น) ยังเก็บไว้ใน DB แต่ไม่แสดงในหน้าที่อ่านอย่างเดียว
 * alias เป็นค่าคงที่ในโค้ดเท่านั้น
 */
export const hasSpecsSql = (alias: string) =>
  `EXISTS (SELECT 1 FROM setting_options t
            WHERE t.category = 'DEVICE_TYPE' AND t.value = ${alias}.device_type AND t.has_specs)`;

/** ช่องสเปคที่ซ่อนเมื่อประเภทไม่มีช่องสเปค (Monitor มีกติกาของตัวเองตามประเภท ไม่รวม) */
export const SPEC_COLUMNS = ['cpu', 'ram', 'hdd', 'vga'] as const;
