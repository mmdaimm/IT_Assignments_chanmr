// คอลัมน์ของไฟล์ Excel ที่ส่งออกจากแต่ละหน้า (รวมไว้ที่เดียว แก้หัวคอลัมน์ได้ง่าย)
import type { XlsxColumn } from "@/lib/xlsx";
import type {
  ActivityLog,
  Device,
  DeviceAssignmentRow,
  DeviceRequest,
  Employee,
} from "@/lib/api";
import { getDeviceDisplayName, upgradeDeviceText } from "@/lib/api";
import {
  ACCESSORIES,
  RECEIPT_RESULTS,
  borrowDue,
  holderName,
  returnConditionOf,
  ACTIVITY_ACTION_LABEL,
  DEVICE_USE_STATUS,
  deviceUseStatus,
  DOC_STATUS_LABEL,
  EMPLOYEE_STATUS_LABEL,
  REQUEST_STATUS_LABEL,
  REQUEST_TYPE_LABEL,
  docStatusOf,
} from "@/lib/constants";

/** หมายเหตุอุปกรณ์เก็บเป็น HTML (rich text) แปลงเป็นข้อความธรรมดาก่อนใส่ Excel */
export function htmlToText(html: string | null): string {
  if (!html) return "";
  // DOMParser ไม่รันสคริปต์ในเอกสารที่แปลง ใช้ดึงข้อความได้ปลอดภัย
  const withBreaks = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d)>/gi, "\n");
  const doc = new DOMParser().parseFromString(withBreaks, "text/html");
  return (doc.body.textContent ?? "").replace(/\n{2,}/g, "\n").trim();
}

export const DEVICE_EXPORT_COLUMNS: XlsxColumn<Device>[] = [
  { header: "ID", value: (d) => d.id, width: 6 },
  { header: "รหัสทรัพย์สิน", value: (d) => d.asset_code },
  { header: "ชื่ออุปกรณ์", value: (d) => getDeviceDisplayName(d) },
  { header: "ประเภท", value: (d) => d.device_type },
  { header: "ยี่ห้อ", value: (d) => d.brand },
  { header: "รุ่น", value: (d) => d.model },
  { header: "Serial", value: (d) => d.serial_number },
  { header: "TeamViewer ID", value: (d) => d.teamview_id },
  { header: "สี", value: (d) => d.color },
  { header: "CPU", value: (d) => d.cpu },
  { header: "VGA", value: (d) => d.vga },
  { header: "RAM", value: (d) => d.ram },
  { header: "HDD", value: (d) => d.hdd },
  { header: "จอ", value: (d) => d.monitor },
  { header: "วันที่ซื้อ", value: (d) => d.purchase_date, width: 12 },
  { header: "หมดประกัน", value: (d) => d.warranty_expiry, width: 12 },
  { header: "สถานะ", value: (d) => DEVICE_USE_STATUS[deviceUseStatus(d)]?.label ?? d.status },
  { header: "หมายเหตุ", value: (d) => htmlToText(d.notes), width: 40 },
];

export const EMPLOYEE_EXPORT_COLUMNS: XlsxColumn<Employee>[] = [
  { header: "รหัสพนักงาน", value: (e) => e.employee_code },
  { header: "ชื่อ", value: (e) => e.first_name },
  { header: "นามสกุล", value: (e) => e.last_name },
  { header: "แผนก", value: (e) => e.department },
  { header: "สถานที่", value: (e) => e.location },
  { header: "อีเมล", value: (e) => e.email },
  { header: "เบอร์โทร", value: (e) => e.phone },
  {
    header: "สถานะ",
    value: (e) => EMPLOYEE_STATUS_LABEL[e.status] ?? e.status,
  },
  {
    header: "อุปกรณ์ที่ถืออยู่",
    value: (e) => Number(e.device_count) || 0,
    width: 14,
  },
];

export const ASSIGNMENT_EXPORT_COLUMNS: XlsxColumn<DeviceAssignmentRow>[] = [
  { header: "รหัสพนักงาน", value: (a) => a.employee_code },
  { header: "ชื่อ-นามสกุล", value: (a) => (a.site_location ? null : holderName(a)) },
  { header: "ไซต์งาน", value: (a) => a.site_location },
  { header: "จุดติดตั้ง", value: (a) => a.site_spot },
  { header: "ผู้ร้องขอ (ไซต์)", value: (a) => a.site_requester },
  { header: "แผนก", value: (a) => a.department },
  { header: "รหัสทรัพย์สิน", value: (a) => a.asset_code },
  { header: "อุปกรณ์", value: (a) => getDeviceDisplayName(a) },
  { header: "ประเภท", value: (a) => a.device_type },
  { header: "ยี่ห้อ", value: (a) => a.brand },
  { header: "รุ่น", value: (a) => a.model },
  { header: "Serial", value: (a) => a.serial_number },
  { header: "TeamViewer ID", value: (a) => a.teamview_id },
  { header: "วันที่เบิก", value: (a) => a.assigned_at, width: 12 },
  { header: "วันที่คืน", value: (a) => a.returned_at, width: 12 },
  { header: "กำหนดคืน (ยืม)", value: (a) => a.due_date, width: 12 },
  { header: "สถานะ", value: (a) => (a.returned_at ? "คืนแล้ว" : "กำลังใช้งาน") },
  { header: "สภาพตอนรับคืน", value: (a) => returnConditionOf(a.return_condition)?.label },
  { header: "ผู้รับคืน", value: (a) => a.returned_by_name },
  {
    header: "เกินกำหนดคืน",
    value: (a) =>
      borrowDue(a.due_date, a.returned_at)?.overdue ? "เกินกำหนด" : "",
  },
  {
    header: "ออกแล้วยังไม่คืน",
    value: (a) => (!a.returned_at && a.employee_status === "INACTIVE" ? "ใช่" : ""),
  },
  { header: "จากใบขอ", value: (a) => a.request_no },
  { header: "หมายเหตุ", value: (a) => a.note, width: 30 },
];

const accessoryText = (r: DeviceRequest) =>
  r.receipt_accessories
    .map((v) => ACCESSORIES.find((a) => a.value === v)?.label ?? v)
    .join(", ");

export const REQUEST_EXPORT_COLUMNS: XlsxColumn<DeviceRequest>[] = [
  { header: "เลขที่ใบ", value: (r) => r.request_no },
  { header: "วันที่ขอ", value: (r) => r.created_at, width: 17 },
  { header: "รหัสพนักงาน", value: (r) => r.employee_code },
  { header: "ผู้ขอ", value: (r) => r.requester_name },
  { header: "แผนก", value: (r) => r.department },
  {
    header: "ประเภทคำขอ",
    value: (r) => REQUEST_TYPE_LABEL[r.request_type] ?? r.request_type,
  },
  { header: "ประเภทอุปกรณ์", value: (r) => r.device_type },
  {
    header: "อุปกรณ์ที่ขออัพเกรด/คืน",
    value: (r) => upgradeDeviceText(r.upgrade_device),
  },
  { header: "จำนวน", value: (r) => r.quantity, width: 8 },
  { header: "วันที่ต้องการใช้", value: (r) => r.needed_date, width: 14 },
  { header: "กำหนดคืน", value: (r) => r.return_due, width: 12 },
  { header: "รายละเอียด", value: (r) => r.details, width: 40 },
  { header: "โปรแกรม", value: (r) => r.programs, width: 30 },
  { header: "สถานะเอกสาร", value: (r) => DOC_STATUS_LABEL[docStatusOf(r)] },
  {
    header: "สถานะอนุมัติ",
    value: (r) => REQUEST_STATUS_LABEL[r.status] ?? r.status,
  },
  { header: "ออกใบโดย", value: (r) => r.issued_by_name },
  { header: "ออกใบเมื่อ", value: (r) => r.issued_at, width: 17 },
  {
    header: "อุปกรณ์ที่ส่งมอบ",
    value: (r) => r.receipt_device_name ?? r.receipt_upgrade_items,
    width: 30,
  },
  { header: "Serial ที่ส่งมอบ", value: (r) => r.receipt_serial },
  { header: "รหัสทรัพย์สิน", value: (r) => r.receipt_code },
  { header: "อุปกรณ์เสริม", value: (r) => accessoryText(r) },
  {
    header: "ผลการรับมอบ",
    value: (r) =>
      RECEIPT_RESULTS.find((x) => x.value === r.receipt_result)?.label,
  },
  { header: "อัปโหลดใบที่เซ็นเมื่อ", value: (r) => r.signed_uploaded_at, width: 17 },
  { header: "ตรวจโดย", value: (r) => r.reviewed_by_name },
  { header: "อนุมัติโดยผู้ขอเอง", value: (r) => (r.self_approved ? "ใช่" : "") },
  { header: "อนุมัติโดยผู้รับโอนเอง", value: (r) => (r.recipient_approved ? "ใช่" : "") },
  { header: "ตรวจเมื่อ", value: (r) => r.reviewed_at, width: 17 },
  { header: "หมายเหตุ IT", value: (r) => r.review_note, width: 30 },
  { header: "ปิดใบโดยยกเว้นเอกสาร", value: (r) => r.docs_waived_by_name, width: 20 },
  { header: "ปิดใบเมื่อ", value: (r) => r.docs_waived_at, width: 17 },
  { header: "เหตุผลที่ยกเว้นเอกสาร", value: (r) => r.docs_waived_note, width: 30 },
];

export const ACTIVITY_EXPORT_COLUMNS: XlsxColumn<ActivityLog>[] = [
  { header: "วันที่-เวลา", value: (l) => l.created_at, width: 19 },
  { header: "รหัสพนักงาน", value: (l) => l.employee_code },
  { header: "ชื่อ", value: (l) => l.employee_name },
  {
    header: "การกระทำ",
    value: (l) => ACTIVITY_ACTION_LABEL[l.action] ?? l.action,
  },
  { header: "รายละเอียด", value: (l) => l.description, width: 40 },
  {
    header: "ผลลัพธ์",
    value: (l) => (l.status_code && l.status_code >= 400 ? "ไม่สำเร็จ" : "สำเร็จ"),
  },
  { header: "รหัสตอบกลับ", value: (l) => l.status_code, width: 10 },
  { header: "IP", value: (l) => l.ip },
  { header: "อุปกรณ์/Browser", value: (l) => l.user_agent, width: 50 },
];
