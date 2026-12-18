import type {
  Device,
  DeviceRequest,
  Employee,
  RequestStatus,
  RequestType,
  SettingCategory,
  SettingOption,
} from "@/lib/api";

/////////////////////////SETTING/////////////////////////
export const SETTING_CATEGORIES: {
  key: SettingCategory;
  label: string;
  usedIn: string; // ข้อมูลที่ใช้ตัวเลือกนี้ แสดงในหน้า Setting
}[] = [
  { key: "DEVICE_TYPE", label: "ประเภทอุปกรณ์", usedIn: "อุปกรณ์" },
  { key: "DEPARTMENT", label: "แผนก", usedIn: "พนักงาน" },
  { key: "LOCATION", label: "สถานที่", usedIn: "พนักงาน" },
  { key: "CPU", label: "CPU", usedIn: "อุปกรณ์" },
  { key: "RAM", label: "RAM", usedIn: "อุปกรณ์" },
  { key: "HDD", label: "Harddisk", usedIn: "อุปกรณ์" },
  { key: "VGA", label: "VGA", usedIn: "อุปกรณ์" },
  { key: "MONITOR", label: "Monitor", usedIn: "อุปกรณ์" },
  { key: "SOFTWARE", label: "Software", usedIn: "อุปกรณ์ซอฟต์แวร์" },
];

// รายชื่อตัวเลือกของหมวดหนึ่ง สำหรับใส่ใน dropdown
export const optionValues = (
  settings: SettingOption[],
  category: SettingCategory,
): string[] =>
  settings.filter((o) => o.category === category).map((o) => o.value);

// ถ้าค่าเดิมของรายการไม่อยู่ในตัวเลือก (เช่น ข้อมูลเก่าก่อนมีหน้า Setting)
// ให้ใส่ไว้ใน dropdown ด้วย ไม่งั้นค่านั้นจะหายตอนกดบันทึก
export const withCurrent = (values: string[], current: string | null) =>
  current && !values.includes(current) ? [...values, current] : values;

// ประเภทที่ติ๊ก "มีสเปคคอม" ไว้ในหน้า Setting จะแสดงช่อง CPU/RAM/VGA/HDD/TeamViewer
export const hasSpecs = (settings: SettingOption[], deviceType: string) =>
  settings.some(
    (o) =>
      o.category === "DEVICE_TYPE" && o.value === deviceType && o.has_specs,
  );

// ประเภทที่มีช่อง Monitor (ตัวจอเอง และเครื่องที่มีจอติดมา) เทียบแบบไม่สนตัวพิมพ์เล็ก-ใหญ่
// (เปลี่ยนชื่อประเภทเหล่านี้ในหน้า Setting ต้องแก้รายการนี้ด้วย)
const MONITOR_DEVICE_TYPES = [
  "monitor",
  "notebook",
  "notebook owner",
  "computer set",
];
export const hasMonitor = (deviceType: string) =>
  MONITOR_DEVICE_TYPES.includes(deviceType.trim().toLowerCase());

// ประเภทที่ติ๊ก "เป็นซอฟต์แวร์" ในหน้า Setting: ชื่อเลือกจากหมวด SOFTWARE
// และไม่มีช่องยี่ห้อ รุ่น สี และรูป 5 รูป
export const isSoftware = (settings: SettingOption[], deviceType: string) =>
  settings.some(
    (o) =>
      o.category === "DEVICE_TYPE" && o.value === deviceType && o.is_software,
  );

/////////////////////////DEVICE/////////////////////////

export const DEVICE_STATUS_DOT: Record<Device["status"], string> = {
  AVAILABLE: "bg-emerald-500 ring-emerald-500/20",
  REPAIR: "bg-amber-500 ring-amber-500/20",
  RETIRED: "bg-rose-500 ring-rose-500/20",
};

export const DEVICE_STATUS_LABEL: Record<Device["status"], string> = {
  AVAILABLE: "พร้อมใช้งาน",
  REPAIR: "ส่งซ่อม",
  RETIRED: "ปลดระวาง",
};

export type DeviceForm = {
  device_name: string;
  device_type: "" | Device["device_type"];
  brand: string;
  model: string;
  serial_number: string;
  teamview_id: string;
  color: string;
  cpu: string;
  ram: string;
  vga: string;
  hdd: string;
  monitor: string;
  purchase_date: string;
  warranty_expiry: string;
  status: Device["status"];
  notes: string;
};

export const DEVICE_EMPTY_FORM: DeviceForm = {
  device_name: "",
  device_type: "",
  brand: "",
  model: "",
  serial_number: "",
  teamview_id: "",
  color: "",
  cpu: "",
  ram: "",
  vga: "",
  hdd: "",
  monitor: "",
  purchase_date: "",
  warranty_expiry: "",
  status: "AVAILABLE",
  notes: "",
};

/////////////////////////EMPLOYEE/////////////////////////
export const EMPLOYEE_STATUS_DOT: Record<Employee["status"], string> = {
  ACTIVE: "bg-emerald-500 ring-emerald-500/20",
  INACTIVE: "bg-rose-500 ring-rose-500/20",
};

export const EMPLOYEE_STATUS_LABEL: Record<Employee["status"], string> = {
  ACTIVE: "ทำงานอยู่",
  INACTIVE: "ออกแล้ว",
};

/** ประเภทคำขอ (BORROW/RETURN/TRANSFER เป็นของใบรุ่นเก่า) */
export const REQUEST_TYPE_LABEL: Record<RequestType, string> = {
  WITHDRAW: "เบิก",
  UPGRADE: "อัพเกรด",
  BORROW: "ยืม",
  RETURN: "คืน",
  TRANSFER: "โอนย้าย",
};

export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  PENDING: "รออนุมัติ",
  APPROVED: "อนุมัติแล้ว",
  REJECTED: "ไม่อนุมัติ",
  CANCELLED: "ยกเลิกแล้ว",
};

export const REQUEST_STATUS_STYLE: Record<RequestStatus, string> = {
  PENDING: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  APPROVED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  REJECTED: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
  CANCELLED: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
};

/** ความยาวสูงสุดของช่องรายละเอียด/โปรแกรมในใบขอเบิก (ให้พอดี 4 บรรทัดในเอกสาร A4) ต้องตรงกับ API */
export const REQUEST_TEXT_MAX = 200;

/* ------------------------- สถานะเอกสาร / การอนุมัติ ------------------------- */

/** สถานะเอกสารของใบขอเบิก (แสดงเป็นสถานะหลัก) เรียงตามลำดับขั้นตอน */
export type DocStatus =
  | "WAIT_REQUEST"
  | "WAIT_APPROVAL"
  | "WAIT_RECEIPT"
  | "COMPLETE"
  | "REJECTED"
  | "CANCELLED";

/** ใบรับพิมพ์/อัปโหลดได้เมื่อ IT อนุมัติแล้ว */
export const hasReceipt = (r: Pick<DeviceRequest, "status">) =>
  r.status === "APPROVED";

/**
 * ยกเลิก = ยกเลิกการขอ, IT ไม่อนุมัติ = ไม่อนุมัติ
 * ยังไม่มีใบเบิกที่เซ็น = รอใบเบิก (IT อนุมัติก่อนได้ ก็ยังรอใบเบิกอยู่)
 * มีใบเบิกแล้วแต่ IT ยังไม่อนุมัติ = รออนุมัติใบเบิก
 * อนุมัติแล้วแต่ยังไม่มีใบรับที่เซ็น = รอใบรับ
 * มีทั้งใบเบิกและใบรับที่เซ็นแล้ว = เอกสารครบถ้วน
 */
export const docStatusOf = (
  r: Pick<DeviceRequest, "status" | "has_signed" | "has_receipt">,
): DocStatus => {
  if (r.status === "CANCELLED") return "CANCELLED";
  if (r.status === "REJECTED") return "REJECTED";
  if (!r.has_signed) return "WAIT_REQUEST";
  if (r.status === "PENDING") return "WAIT_APPROVAL";
  return r.has_receipt ? "COMPLETE" : "WAIT_RECEIPT";
};

export const DOC_STATUSES: DocStatus[] = [
  "WAIT_REQUEST",
  "WAIT_APPROVAL",
  "WAIT_RECEIPT",
  "COMPLETE",
  "REJECTED",
  "CANCELLED",
];

export const DOC_STATUS_LABEL: Record<DocStatus, string> = {
  WAIT_REQUEST: "รอใบเบิก",
  WAIT_APPROVAL: "รออนุมัติใบเบิก",
  WAIT_RECEIPT: "รอใบรับ",
  COMPLETE: "เอกสารครบถ้วน",
  REJECTED: "ไม่อนุมัติ",
  CANCELLED: "ยกเลิกการขอ",
};

export const DOC_STATUS_STYLE: Record<DocStatus, string> = {
  WAIT_REQUEST: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  WAIT_APPROVAL: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  WAIT_RECEIPT: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  COMPLETE: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  REJECTED: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
  CANCELLED: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
};

/** ผลการอนุมัติของฝ่าย IT (ใบที่ยกเลิกแล้ว = null ไม่ต้องแสดง) */
export function approvalDisplay(r: Pick<DeviceRequest, "status">) {
  if (r.status === "CANCELLED") return null;
  return {
    label: REQUEST_STATUS_LABEL[r.status],
    style: REQUEST_STATUS_STYLE[r.status],
  };
}

/** ผู้ขออัปโหลดใบเบิกที่เซ็นได้: รออนุมัติ หรืออนุมัติแล้ว (IT อนุมัติก่อนเอกสารครบได้) */
export const canUploadSigned = (r: Pick<DeviceRequest, "status">) =>
  r.status === "PENDING" || r.status === "APPROVED";
