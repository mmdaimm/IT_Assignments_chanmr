import type { Device, Employee, SettingCategory, SettingOption } from "./api";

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
    (o) => o.category === "DEVICE_TYPE" && o.value === deviceType && o.has_specs,
  );

// ประเภทที่มีช่อง Monitor (ตัวจอเอง และเครื่องที่มีจอติดมา)
const MONITOR_DEVICE_TYPES = ["MONITOR", "LAPTOP", "DESKTOP SET"];
export const hasMonitor = (deviceType: string) =>
  MONITOR_DEVICE_TYPES.includes(deviceType);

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

export const DEVICE_ASSIGNMENT_ROW_EMPTY_FORM: DeviceAssignmentRowForm = {
  device_id: "",
  employee_id: "",
  assigned_at: "",
  returned_at: "",
  note: "",
  device_name: "",
  device_type: "",
  brand: "",
  model: "",
  serial_number: "",
  teamview_id: "",
  employee_code: "",
  first_name: "",
  last_name: "",
  department: "",
};

export type DeviceAssignmentRowForm = {
  device_id: number | "";
  employee_id: number | "";
  assigned_at: string;
  returned_at: string | "";
  note: string;
  device_name: string;
  device_type: "" | Device["device_type"];
  brand: string;
  model: string;
  serial_number: string;
  teamview_id: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  department: string;
};
