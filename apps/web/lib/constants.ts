import type {
  Accessory,
  ActivityAction,
  Device,
  DeviceAssignmentRow,
  DeviceRequest,
  Employee,
  ReceiptResult,
  ReturnCondition,
  RequestStatus,
  RequestType,
  SettingCategory,
  SettingOption,
  SpecGroup,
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

// รายชื่อตัวเลือกของหมวดหนึ่ง สำหรับใส่ใน dropdown (ไม่รวมตัวเลือกที่ปิดใช้งาน)
export const optionValues = (
  settings: SettingOption[],
  category: SettingCategory,
): string[] =>
  settings.filter((o) => o.category === category && o.is_active).map((o) => o.value);

/** ตัวเลือกที่ปิดใช้งานแล้ว (ใช้บอกเหตุผลตอนนำเข้า Excel) */
export const closedOptionValues = (settings: SettingOption[], category: SettingCategory) =>
  settings.filter((o) => o.category === category && !o.is_active).map((o) => o.value);

// ถ้าค่าเดิมของรายการไม่อยู่ในตัวเลือก (เช่น ข้อมูลเก่าก่อนมีหน้า Setting)
// ให้ใส่ไว้ใน dropdown ด้วย ไม่งั้นค่านั้นจะหายตอนกดบันทึก
export const withCurrent = (values: string[], current: string | null) =>
  current && !values.includes(current) ? [...values, current] : values;

/** หมวดตัวเลือกที่แยกตามกลุ่มสเปค */
export const SPEC_CATEGORIES: SettingCategory[] = ["CPU", "RAM", "HDD", "VGA", "MONITOR"];

export const SPEC_GROUP_LABEL: Record<SpecGroup, string> = {
  COMPUTER: "คอมพิวเตอร์",
  MOBILE: "มือถือ / แท็บเล็ต",
};

/** กลุ่มสเปคของประเภทอุปกรณ์ (null = ไม่มีช่องสเปค) */
export const specGroupOf = (settings: SettingOption[], deviceType: string) =>
  settings.find((o) => o.category === "DEVICE_TYPE" && o.value === deviceType)?.spec_group ?? null;

/**
 * ตัวเลือกสเปคของประเภทอุปกรณ์นี้: ตัวเลือกของกลุ่มเดียวกัน + ตัวเลือกที่ใช้ได้ทุกกลุ่ม
 * ประเภทที่ไม่มีกลุ่มสเปค (เช่น Monitor ที่มีแค่ช่องจอ) แสดงทุกตัวเลือก
 */
export const specOptionValues = (
  settings: SettingOption[],
  category: SettingCategory,
  deviceType: string,
) => {
  const group = specGroupOf(settings, deviceType);
  return settings
    .filter(
      (o) =>
        o.category === category && o.is_active && (!group || !o.spec_group || o.spec_group === group),
    )
    .map((o) => o.value);
};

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
  "mobile",
  "tablet",
];
export const hasMonitor = (deviceType: string) =>
  MONITOR_DEVICE_TYPES.includes(deviceType.trim().toLowerCase());

// ประเภทที่ติ๊ก "เป็นซอฟต์แวร์" ในหน้า Setting: ชื่อเลือกจากหมวด SOFTWARE
// และไม่มีช่องยี่ห้อ รุ่น สี และรูป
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

/** ป้ายสถานะในตาราง (สีพื้นอ่อน + ตัวอักษร) */
export const DEVICE_STATUS_BADGE: Record<Device["status"], string> = {
  AVAILABLE: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  REPAIR: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  RETIRED: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
};

export const DEVICE_STATUS_LABEL: Record<Device["status"], string> = {
  AVAILABLE: "พร้อมใช้งาน",
  REPAIR: "ส่งซ่อม",
  RETIRED: "ปลดระวาง",
};

/**
 * สถานะที่แสดงในหน้ารายชื่ออุปกรณ์: พร้อมใช้งานแยกเป็น ว่าง (อยู่ในคลัง) กับ จับคู่อยู่ (พนักงานหรือไซต์งานถืออยู่)
 * สถานะจริงใน DB ยังเป็น AVAILABLE / REPAIR / RETIRED (ฟอร์มแก้ไขใช้ค่านั้น)
 */
export type DeviceUseStatus = "FREE" | "IN_USE" | "REPAIR" | "RETIRED";
export const deviceUseStatus = (d: Pick<Device, "status" | "in_use">): DeviceUseStatus =>
  d.status === "AVAILABLE" ? (d.in_use ? "IN_USE" : "FREE") : d.status;
export const DEVICE_USE_STATUS: Record<DeviceUseStatus, { label: string; badge: string; dot: string }> = {
  FREE: {
    label: "ว่าง",
    badge: DEVICE_STATUS_BADGE.AVAILABLE,
    dot: DEVICE_STATUS_DOT.AVAILABLE,
  },
  IN_USE: {
    label: "จับคู่อยู่",
    badge: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
    dot: "bg-sky-500 ring-sky-500/20",
  },
  REPAIR: { label: DEVICE_STATUS_LABEL.REPAIR, badge: DEVICE_STATUS_BADGE.REPAIR, dot: DEVICE_STATUS_DOT.REPAIR },
  RETIRED: { label: DEVICE_STATUS_LABEL.RETIRED, badge: DEVICE_STATUS_BADGE.RETIRED, dot: DEVICE_STATUS_DOT.RETIRED },
};

export type DeviceForm = {
  asset_code: string;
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
  asset_code: "",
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

/** ป้ายสถานะในตาราง (สีพื้นอ่อน + ตัวอักษร) */
export const EMPLOYEE_STATUS_BADGE: Record<Employee["status"], string> = {
  ACTIVE: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  INACTIVE: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
};

export const EMPLOYEE_STATUS_LABEL: Record<Employee["status"], string> = {
  ACTIVE: "ทำงานอยู่",
  INACTIVE: "ออกแล้ว",
};

/** ประเภทคำขอ */
export const REQUEST_TYPE_LABEL: Record<RequestType, string> = {
  WITHDRAW: "เบิก",
  UPGRADE: "อัพเกรด",
  BORROW: "ยืม",
  RETURN: "คืน",
  TRANSFER: "โอนย้าย",
  REPAIR: "ซ่อม",
};

/** ชื่อเอกสารตามประเภทคำขอ เช่น "ใบเบิก" "ใบยืม" "ใบคืน" "ใบอัพเกรด" "ใบแจ้งซ่อม" */
export const docName = (r: Pick<DeviceRequest, "request_type">) =>
  r.request_type === "REPAIR" ? "ใบแจ้งซ่อม" : `ใบ${REQUEST_TYPE_LABEL[r.request_type]}`;

/** ใบแจ้งซ่อม: ไม่มีเอกสารให้พิมพ์/เซ็น IT รับเรื่อง แล้วปิดงานพร้อมผลการซ่อม */
export const isRepair = (r: Pick<DeviceRequest, "request_type">) => r.request_type === "REPAIR";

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
  | "WAIT_ISSUE"
  | "WAIT_REQUEST"
  | "WAIT_APPROVAL"
  | "WAIT_RECEIPT"
  | "COMPLETE"
  | "WAIVED"
  | "REJECTED"
  | "CANCELLED";

/**
 * ใบรับแยก (แบบเดิม) มีเฉพาะใบที่อนุมัติก่อนมีขั้นตอนออกใบเบิก
 * ใบเบิกแบบใหม่ (issued_at) รวมส่วนรับมอบไว้ในใบแล้ว
 */
export const hasReceipt = (r: Pick<DeviceRequest, "status" | "issued_at" | "request_type">) =>
  r.status === "APPROVED" && !r.issued_at && !isRepair(r);

/**
 * ยกเลิก = ยกเลิกการขอ, IT ไม่อนุมัติ = ไม่อนุมัติ
 * รออนุมัติ: ยังไม่ออกใบ = รอ IT ออกใบเบิก → ยังไม่มีใบที่เซ็น = รอผู้ขอเซ็น → มีแล้ว = รออนุมัติ
 * อนุมัติแล้ว: ใบเก่าที่ยังไม่มีใบเบิก/ใบรับที่เซ็น = รอเอกสารนั้น (IT ปิดใบแล้ว = ยกเว้นเอกสาร) ที่เหลือ = เอกสารครบถ้วน
 */
export const docStatusOf = (
  r: Pick<
    DeviceRequest,
    | "status"
    | "issued_at"
    | "has_signed"
    | "has_receipt"
    | "docs_waived_at"
    | "request_type"
    | "repair_accepted_at"
  >,
): DocStatus => {
  if (r.status === "CANCELLED") return "CANCELLED";
  if (r.status === "REJECTED") return "REJECTED";
  // แจ้งซ่อม: รอ IT รับเรื่อง (WAIT_ISSUE) → กำลังซ่อม (WAIT_APPROVAL) → ซ่อมเสร็จ (COMPLETE)
  if (isRepair(r)) {
    if (r.status === "APPROVED") return "COMPLETE";
    return r.repair_accepted_at ? "WAIT_APPROVAL" : "WAIT_ISSUE";
  }
  if (r.status === "PENDING") {
    if (!r.issued_at) return "WAIT_ISSUE";
    return r.has_signed ? "WAIT_APPROVAL" : "WAIT_REQUEST";
  }
  if (docsComplete(r)) return "COMPLETE";
  if (r.docs_waived_at) return "WAIVED";
  return r.has_signed ? "WAIT_RECEIPT" : "WAIT_REQUEST";
};

/** เอกสารที่เซ็นครบ: มีใบเบิกที่เซ็น และ (ใบเก่า) มีใบรับที่เซ็น */
export const docsComplete = (
  r: Pick<DeviceRequest, "issued_at" | "has_signed" | "has_receipt" | "request_type">,
) => isRepair(r) || (r.has_signed && (!!r.issued_at || r.has_receipt));

/** จับคู่ได้: เอกสารครบ หรือ IT ปิดใบเก่าโดยยกเว้นเอกสารแล้ว (ตรงกับที่ API ตรวจ) */
export const docsAllowPairing = (
  r: Pick<DeviceRequest, "issued_at" | "has_signed" | "has_receipt" | "docs_waived_at" | "request_type">,
) => docsComplete(r) || !!r.docs_waived_at;

export const DOC_STATUSES: DocStatus[] = [
  "WAIT_ISSUE",
  "WAIT_REQUEST",
  "WAIT_APPROVAL",
  "WAIT_RECEIPT",
  "COMPLETE",
  "WAIVED",
  "REJECTED",
  "CANCELLED",
];

export const DOC_STATUS_LABEL: Record<DocStatus, string> = {
  WAIT_ISSUE: "รอ IT ออกใบ",
  WAIT_REQUEST: "รอผู้ขอเซ็น",
  WAIT_APPROVAL: "รออนุมัติ",
  WAIT_RECEIPT: "รอใบรับ (แบบเดิม)",
  COMPLETE: "เอกสารครบถ้วน",
  WAIVED: "ยกเว้นเอกสาร",
  REJECTED: "ไม่อนุมัติ",
  CANCELLED: "ยกเลิกการขอ",
};

export const DOC_STATUS_STYLE: Record<DocStatus, string> = {
  WAIT_ISSUE: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
  WAIT_REQUEST: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  WAIT_APPROVAL: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  WAIT_RECEIPT: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  COMPLETE: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  WAIVED: "bg-teal-500/10 text-teal-700 dark:text-teal-300",
  REJECTED: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
  CANCELLED: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
};

/** ผลการอนุมัติของฝ่าย IT (ใบที่ยกเลิกแล้ว = null ไม่ต้องแสดง) */
export function approvalDisplay(r: Pick<DeviceRequest, "status" | "request_type">) {
  if (r.status === "CANCELLED") return null;
  return {
    label:
      isRepair(r) && r.status === "APPROVED"
        ? "ปิดงานแล้ว"
        : isRepair(r) && r.status === "REJECTED"
          ? "ไม่รับซ่อม"
          : REQUEST_STATUS_LABEL[r.status],
    style: REQUEST_STATUS_STYLE[r.status],
  };
}

/**
 * ผู้ขออัปโหลดใบเบิกที่เซ็นได้: หลัง IT ออกใบเบิก เปลี่ยนไฟล์ได้จนกว่า IT จะจับคู่อุปกรณ์เครื่องแรก (file_locked)
 * ใบเก่าที่อนุมัติไปก่อนและยังไม่มีไฟล์ อัปโหลดตามได้
 */
export const canUploadSigned = (
  r: Pick<DeviceRequest, "status" | "issued_at" | "has_signed" | "file_locked" | "request_type">,
) =>
  !isRepair(r) &&
  ((r.status === "PENDING" && !!r.issued_at) ||
    (r.status === "APPROVED" && !(r.file_locked && r.has_signed)));

/** ผู้ขอพิมพ์ใบเบิกไปเซ็นได้หลัง IT ออกใบแล้ว (ใบที่ยกเลิกพิมพ์ไม่ได้) */
export const canPrintRequest = (r: Pick<DeviceRequest, "status" | "issued_at" | "request_type">) =>
  !isRepair(r) && r.status !== "CANCELLED" && (r.status !== "PENDING" || !!r.issued_at);

/** ชื่อสถานะที่แสดง (ใบแจ้งซ่อมใช้คำตามขั้นตอนซ่อม) */
export const docStatusLabel = (r: Pick<DeviceRequest, "request_type">, doc: DocStatus) =>
  isRepair(r) ? (REPAIR_STATUS_LABEL[doc] ?? DOC_STATUS_LABEL[doc]) : DOC_STATUS_LABEL[doc];

const REPAIR_STATUS_LABEL: Partial<Record<DocStatus, string>> = {
  WAIT_ISSUE: "รอ IT รับเรื่อง",
  WAIT_APPROVAL: "กำลังซ่อม",
  COMPLETE: "ซ่อมเสร็จ",
  REJECTED: "ไม่รับซ่อม",
};

/** อุปกรณ์เสริมในส่วนรับมอบของใบเบิก (ลำดับตามแบบฟอร์ม) */
/** ผลการรับมอบ (ตรงกับช่องในแบบฟอร์ม v9) */
export const RECEIPT_RESULTS: { value: ReceiptResult; label: string }[] = [
  { value: "COMPLETE", label: "ครบถ้วน" },
  { value: "INCOMPLETE", label: "ไม่ครบ" },
  { value: "PROBLEM", label: "พบปัญหา" },
];

/**
 * สถานะกำหนดคืนของการยืม (ยังไม่คืน) เช่น "คืน 2027-01-15" / "เกินกำหนด 3 วัน"
 * null = ไม่ใช่การยืม หรือคืนแล้ว
 */
export const borrowDue = (
  dueDate: string | null | undefined,
  returnedAt: string | null = null,
) => {
  if (!dueDate || returnedAt) return null;
  const todayYmd = new Date().toLocaleDateString("en-CA");
  const days = Math.round(
    (Date.parse(todayYmd) - Date.parse(dueDate)) / 86_400_000,
  );
  return days > 0
    ? { overdue: true, label: `เกินกำหนดคืน ${days} วัน` }
    : { overdue: false, label: days === 0 ? "คืนวันนี้" : `คืน ${dueDate}` };
};

/** สีป้ายกำหนดคืน */
export const BORROW_BADGE = {
  ok: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  overdue: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

/* ------------------------------ ไซต์งาน ------------------------------ */

/** สภาพตอนรับคืนจากไซต์ (ตรงกับ API: ชำรุด = เครื่องเป็นส่งซ่อม · สูญหาย = ปลดระวาง) */
export const RETURN_CONDITIONS: {
  value: ReturnCondition;
  label: string;
  hint: string;
  tone: string;
}[] = [
  {
    value: "GOOD",
    label: "ปกติ",
    hint: "เครื่องกลับเข้าคลัง พร้อมให้เบิก",
    tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  {
    value: "DAMAGED",
    label: "ชำรุด",
    hint: "เครื่องเปลี่ยนเป็นส่งซ่อม",
    tone: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
  {
    value: "LOST",
    label: "สูญหาย",
    hint: "เครื่องเปลี่ยนเป็นปลดระวาง",
    tone: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
  },
];
export const returnConditionOf = (value: ReturnCondition | null) =>
  RETURN_CONDITIONS.find((c) => c.value === value);

/** สีป้าย "ไซต์งาน" */
export const SITE_BADGE = "bg-violet-500/10 text-violet-700 dark:text-violet-300";

type Holder = Pick<DeviceAssignmentRow, "site_location" | "first_name" | "last_name">;
/** ชื่อผู้ถือ: ชื่อพนักงาน หรือ "ไซต์ ..." */
export const holderName = (a: Holder) =>
  a.site_location
    ? `ไซต์ ${a.site_location}`
    : `${a.first_name ?? ""} ${a.last_name ?? ""}`.trim();

export const ACCESSORIES: { value: Accessory; label: string }[] = [
  { value: "ADAPTER", label: "Adapter" },
  { value: "MOUSE", label: "Mouse" },
  { value: "KEYBOARD", label: "Keyboard" },
  { value: "BAG", label: "กระเป๋า" },
];

/* ---------------------------- บันทึกการใช้งาน ---------------------------- */

/**
 * จำนวนแถวต่อหน้าเริ่มต้น (page.tsx โหลดหน้าแรกจาก server ด้วยค่านี้)
 * ต้องอยู่ไฟล์นี้ ไม่ใช่ใน activity-view ("use client" ส่งค่าข้ามไป server component ไม่ได้)
 */
export const ACTIVITY_PAGE_SIZE = 25;

export const ACTIVITY_ACTION_LABEL: Record<ActivityAction, string> = {
  LOGIN: "เข้าสู่ระบบ",
  LOGOUT: "ออกจากระบบ",
  CREATE: "เพิ่ม",
  UPDATE: "แก้ไข",
  DELETE: "ลบ",
  VIEW: "เปิดดูเอกสาร",
};

export const ACTIVITY_ACTION_STYLE: Record<ActivityAction, string> = {
  LOGIN: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  LOGOUT: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
  CREATE: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  UPDATE: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  DELETE: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
  VIEW: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
};
