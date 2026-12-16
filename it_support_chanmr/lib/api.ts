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
  device_type: DeviceType;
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

// ประเภทอุปกรณ์เพิ่ม/แก้ได้จากหน้า Setting จึงเป็น string ไม่ใช่รายการตายตัว
export type DeviceType = string;

export type SettingCategory =
  | "DEVICE_TYPE"
  | "DEPARTMENT"
  | "LOCATION"
  | "CPU"
  | "RAM"
  | "HDD"
  | "VGA"
  | "MONITOR";

export type SettingOption = {
  id: number;
  category: SettingCategory;
  value: string;
  has_specs: boolean; // ใช้กับ DEVICE_TYPE: แสดงช่องสเปคคอมในฟอร์มอุปกรณ์
  usage_count: number; // จำนวนอุปกรณ์/พนักงานที่ใช้ค่านี้อยู่
};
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
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      // ห้ามส่ง Content-Type json ตอนไม่มี body (เช่น DELETE) เพราะ Fastify จะตอบ 400
      ...(body !== undefined && {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw new Error("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
  }
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.message ?? "บันทึกไม่สำเร็จ");
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/**
 * ชื่ออุปกรณ์อัตโนมัติ
 * 1. มีทั้งยี่ห้อและรุ่น   → "ยี่ห้อ รุ่น" (ทุกประเภท รวม DESKTOP)
 * 2. มีไม่ครบ           → Serial
 * 3. ไม่มี Serial        → TeamViewer ID (กรณี DESKTOP คอมประกอบ)
 * ถ้าไม่มีค่าเลย ใช้ยี่ห้อหรือรุ่นที่มี แล้วค่อยใช้ชื่อประเภท
 */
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

  if (brand && model) return `${brand} ${model}`;
  return serial || tv || brand || model || d.device_type;
}

export const createDevice = (input: DeviceInput) =>
  send<Device>("POST", "/devices", input);
export const updateDevice = (id: number, input: DeviceInput) =>
  send<Device>("PATCH", `/devices/${id}`, input);
// ลบถาวร: API ยอมเฉพาะอุปกรณ์ที่ปลดระวางแล้วและไม่มีประวัติการเบิก
export const deleteDevice = (id: number) =>
  send<void>("DELETE", `/devices/${id}`);

/* ---------------------------- รูปภาพอุปกรณ์ ---------------------------- */

// ช่องรูปของอุปกรณ์ทุกชิ้น (key ต้องตรงกับ slot_key ที่เก็บใน DB)
export const PICTURE_SLOTS = [
  { key: "requisitionForm", label: "รูปใบเบิกอุปกรณ์" },
  { key: "receiptForm", label: "รูปใบรับอุปกรณ์" },
  { key: "devicePhoto1", label: "รูปอุปกรณ์ 1" },
  { key: "devicePhoto2", label: "รูปอุปกรณ์ 2" },
  { key: "devicePhoto3", label: "รูปอุปกรณ์ 3" },
] as const;

export type PictureSlot = (typeof PICTURE_SLOTS)[number]["key"];

export type DevicePicture = {
  id: number;
  device_id: number;
  slot_key: string;
  file_path: string; // เช่น /uploads/devices/dev-1-receiptForm-1734250000.jpg
  created_at: string;
};

// ต้องตรงกับที่ API รับ (multipart limit 5 MB, jpg/png/webp)
export const PICTURE_MAX_BYTES = 5 * 1024 * 1024;
export const PICTURE_ACCEPT = "image/jpeg,image/png,image/webp";

/** URL เต็มของไฟล์ที่อัปโหลด (file_path จาก API เป็น path ของเซิร์ฟเวอร์ API) */
export const fileUrl = (filePath: string) => `${API_URL}${filePath}`;

/** ชื่อไฟล์จาก file_path สำหรับแสดงในฟอร์มแก้ไข */
export const fileNameOf = (filePath: string) =>
  filePath.slice(filePath.lastIndexOf("/") + 1);

export const getDevicePictures = (deviceId: number) =>
  request<DevicePicture[]>(`/devices/${deviceId}/pictures`);

/** อัปโหลดหลายรูปในครั้งเดียว ช่องเดิมที่มีรูปอยู่แล้วจะถูกแทนที่ */
export async function uploadDevicePictures(
  deviceId: number,
  files: Partial<Record<PictureSlot, File>>,
) {
  const body = new FormData();
  for (const [slot, file] of Object.entries(files)) {
    if (file) body.append(slot, file);
  }
  let res: Response;
  try {
    // ไม่ต้องตั้ง Content-Type เอง browser จะใส่ boundary ของ multipart ให้
    res = await fetch(`${API_URL}/devices/${deviceId}/pictures`, {
      method: "POST",
      body,
    });
  } catch {
    throw new Error("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
  }
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.message ?? "อัปโหลดรูปไม่สำเร็จ");
  }
}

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
// อุปกรณ์ที่พนักงานถืออยู่ตอนนี้ (จาก GET /employees/:id)
export type HeldDevice = {
  assignment_id: number;
  assigned_at: string;
  device_id: number;
  device_name: string;
  device_type: DeviceType;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  teamview_id: string | null;
};
export const getEmployee = (id: number) =>
  request<Omit<Employee, "device_count"> & { devices: HeldDevice[] }>(
    `/employees/${id}`,
  );
// ลบถาวร: API ยอมเฉพาะพนักงานที่ออกแล้วและไม่มีประวัติการเบิก
export const deleteEmployee = (id: number) =>
  send<void>("DELETE", `/employees/${id}`);

export const createAssignment = (input: AssignmentInput) =>
  send<DeviceAssignmentRow>("POST", "/assignments", input);
export const updateAssignment = (id: number, input: AssignmentInput) =>
  send<DeviceAssignmentRow>("PATCH", `/assignments/${id}`, input);

export const getSettings = () => request<SettingOption[]>("/settings");
export const createSetting = (input: {
  category: SettingCategory;
  value: string;
  has_specs?: boolean;
}) => send<SettingOption>("POST", "/settings", input);
export const updateSetting = (
  id: number,
  input: { value?: string; has_specs?: boolean },
) => send<SettingOption>("PATCH", `/settings/${id}`, input);
export const deleteSetting = (id: number) =>
  send<void>("DELETE", `/settings/${id}`);

export const getEmployees = () => request<Employee[]>("/employees");
export const getDevices = () => request<Device[]>("/devices");
export const getAssignments = () =>
  request<DeviceAssignmentRow[]>("/assignments");
