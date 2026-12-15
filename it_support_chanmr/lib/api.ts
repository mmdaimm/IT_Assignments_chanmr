export type DeviceInput = Partial<
  Omit<Device, "id" | "created_at" | "updated_at">
>;

export type Employee = {
  id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  department: string | null;
  location: string | null;
  email: string | null;
  phone: string | null;
  status: "ACTIVE" | "INACTIVE";
  device_count: number;
};

export type Device = {
  id: number;
  device_name: string;
  device_type:
    | "LAPTOP"
    | "DESKTOP"
    | "MONITOR"
    | "PRINTER"
    | "PHONE"
    | "NETWORK"
    | "DESKTOP SET";
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  teamview_id: string | null;
  color: string | null;
  cpu: string | null;
  vga: string | null;
  ram: string | null;
  hdd: string | null;
  monitor: string | null;
  picture: string | null;
  purchase_date: string | null;
  warranty_expiry: string | null;
  status: "AVAILABLE" | "REPAIR" | "RETIRED";
  notes: string | null;
};

export type Device_assignments = {
  id: number;
  device_id: number;
  employee_id: number;
  assigned_at: string;
  returned_at: string;
  note: string;
};

export type DeviceAssignmentRow = {
  id: number;
  device_id: number;
  employee_id: number;
  assigned_at: string;
  returned_at: string | null;
  note: string | null;
  device_name: string;
  device_type: Device["device_type"];
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  teamview_id: string | null;
  employee_code: string;
  first_name: string;
  last_name: string;
  department: string | null;
};

export type DeviceType =
  "LAPTOP" | "DESKTOP" | "MONITOR" | "PRINTER" | "NETWORK" | "PHONE" | "DESKTOP SET";
export type DeviceStatus = "active" | "maintenance" | "inactive";

// ฝั่ง server ของ Next.js ใน Docker ใช้ API_URL (http://api:4000)
// ฝั่ง browser ไม่เห็น API_URL จึงใช้ NEXT_PUBLIC_API_URL แล้ว fallback เป็น localhost
// ทุกหน้าควรเรียก API ผ่านฟังก์ชันในไฟล์นี้ ไม่ต้อง fetch เอง
const API_URL =
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:4000";

async function request<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`เรียก API ไม่สำเร็จ (${res.status}) ${path}`);
  return res.json() as Promise<T>;
}

async function send<T>(
  method: "POST" | "PATCH",
  path: string,
  body: unknown,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
  }
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.message ?? "บันทึกไม่สำเร็จ");
  }
  return res.json() as Promise<T>;
}

export function getDeviceDisplayName(d: {
  device_type: Device["device_type"];
  brand?: string | null;
  model?: string | null;
  serial_number?: string | null;
  teamview_id?: string | null;
}): string {
  const brand = d.brand?.trim() ?? "";
  const model = d.model?.trim() ?? "";
  const serial = d.serial_number?.trim() ?? "";
  const tv = d.teamview_id?.trim() ?? "";

  const isCustomBuild = d.device_type === "DESKTOP" && !brand;

  if (isCustomBuild && tv) return tv;
  if (serial) return serial;

  const brandModel = [brand, model].filter(Boolean).join(" ");
  if (brandModel) return brandModel;

  if (tv) return tv;
  return d.device_type;
}

export const createDevice = (input: DeviceInput) =>
  send<Device>("POST", "/devices", input);
export const updateDevice = (id: number, input: DeviceInput) =>
  send<Device>("PATCH", `/devices/${id}`, input);

export type EmployeeInput = Partial<Omit<Employee, "id" | "device_count">>;

export type AssignmentInput = {
  device_id?: number;
  employee_id?: number;
  assigned_at?: string;
  returned_at?: string | null;
  note?: string | null;
};

// API คืนข้อมูลพนักงานโดยไม่มี device_count
export const createEmployee = (input: EmployeeInput) =>
  send<Omit<Employee, "device_count">>("POST", "/employees", input);
export const updateEmployee = (id: number, input: EmployeeInput) =>
  send<Omit<Employee, "device_count">>("PATCH", `/employees/${id}`, input);

export const createAssignment = (input: AssignmentInput) =>
  send<DeviceAssignmentRow>("POST", "/assignments", input);
export const updateAssignment = (id: number, input: AssignmentInput) =>
  send<DeviceAssignmentRow>("PATCH", `/assignments/${id}`, input);

export const getEmployees = () => request<Employee[]>("/employees");
export const getDevices = () => request<Device[]>("/devices");
export const getAssignments = () =>
  request<DeviceAssignmentRow[]>("/assignments");
