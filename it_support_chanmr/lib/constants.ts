import type { Device, DeviceType, Employee } from "./api";

/////////////////////////DEVICE/////////////////////////
export const DEVICE_TYPES: DeviceType[] = [
  "LAPTOP",
  "DESKTOP",
  "DESKTOP SET",
  "MONITOR",
  "PRINTER",
  "NETWORK",
  "PHONE",
];

// ชนิดที่มีสเปคคอม (CPU/RAM/VGA/Monitor)
export const COMPUTER_TYPES: DeviceType[] = ["LAPTOP", "DESKTOP", "DESKTOP SET"];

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
