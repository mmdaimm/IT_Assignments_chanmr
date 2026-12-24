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
  /** ผูกบัญชี LINE แล้วหรือยัง (ใช้ log in) */
  /** ผูกบัญชี LINE แล้ว (API ส่งให้เฉพาะแผนก IT) */
  line_linked?: boolean;
};

export type Device = {
  id: number;
  /** รหัสทรัพย์สินบนสติกเกอร์ QR (API สร้างให้ตอนเพิ่ม ถ้าไม่ได้กรอก) */
  asset_code: string | null;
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
  purchase_date: string | null;
  warranty_expiry: string | null;
  status: "AVAILABLE" | "REPAIR" | "RETIRED";
  /** ยังจับคู่อยู่กับพนักงานหรือไซต์งาน (มาจาก GET /devices · ใช้แยก "ว่าง" กับ "จับคู่อยู่") */
  in_use?: boolean;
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

/** สภาพเครื่องตอนรับคืนจากไซต์ */
export type ReturnCondition = "GOOD" | "DAMAGED" | "LOST";

/**
 * การจับคู่ 1 รายการ: ผู้ถือเป็นพนักงาน (employee_id) หรือไซต์งาน (site_location) อย่างใดอย่างหนึ่ง
 * ไซต์งาน = ไม่มีคนเซ็นรับ ช่องพนักงานเป็น null
 */
export type DeviceAssignmentRow = {
  id: number;
  asset_code: string | null;
  device_id: number;
  employee_id: number | null;
  /** ไซต์งานที่อุปกรณ์ติดตั้งอยู่ (null = จับคู่กับพนักงาน) */
  site_location: string | null;
  /** จุดติดตั้งที่ไซต์ เช่น ตู้ไฟชั้น 2 */
  site_spot: string | null;
  /** คนที่ไซต์ที่ร้องขอ (ข้อความอ้างอิง ไม่ได้เซ็น) */
  site_requester: string | null;
  assigned_at: string;
  returned_at: string | null;
  /** สภาพตอนรับคืนจากไซต์ */
  return_condition: ReturnCondition | null;
  /** IT ที่รับคืนจากไซต์ */
  returned_by_name: string | null;
  note: string | null;
  device_name: string;
  device_type: Device["device_type"];
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  teamview_id: string | null;
  employee_code: string | null;
  first_name: string | null;
  last_name: string | null;
  department: string | null;
  /** จับคู่จากใบขอใบไหน (null = จับคู่เองที่หน้าจับคู่) */
  request_id: number | null;
  request_no: string | null;
  request_type: RequestType | null;
  /** กำหนดคืน (เฉพาะการยืม) YYYY-MM-DD */
  due_date: string | null;
  /** สถานะของผู้ถือครอง (ออกแล้ว + ยังไม่คืน = IT ต้องตามเครื่อง) · ไซต์งาน = null */
  employee_status: Employee["status"] | null;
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
  | "MONITOR"
  | "SOFTWARE"; // รายชื่อโปรแกรม (ใช้เป็นชื่ออุปกรณ์ประเภท SOFTWARE)

/** กลุ่มสเปค: แยกตัวเลือก CPU/RAM/HDD/VGA/จอ ของคอมกับมือถือ */
export type SpecGroup = "COMPUTER" | "MOBILE";

export type SettingOption = {
  id: number;
  category: SettingCategory;
  value: string;
  has_specs: boolean; // ใช้กับ DEVICE_TYPE: แสดงช่องสเปคในฟอร์มอุปกรณ์ (= มีกลุ่มสเปค)
  /** DEVICE_TYPE: ใช้สเปคกลุ่มไหน (null = ไม่มีช่องสเปค) · หมวดสเปค: ใช้กับกลุ่มไหน (null = ทุกกลุ่ม) */
  spec_group: SpecGroup | null;
  is_software: boolean; // ใช้กับ DEVICE_TYPE: ชื่อเลือกจากหมวด SOFTWARE, ไม่มียี่ห้อ/รุ่น/สี/รูป
  /** false = ปิดใช้งาน ไม่แสดงใน dropdown (เช่น ไซต์งานที่โครงการเสร็จแล้ว) ข้อมูลเดิมยังใช้ค่านี้ได้ */
  is_active: boolean;
  usage_count: number; // จำนวนอุปกรณ์/พนักงานที่ใช้ค่านี้อยู่
  /** LOCATION: อุปกรณ์ที่ยังอยู่ที่ไซต์ (ยังไม่รับคืน) */
  site_devices: number;
};
export type DeviceStatus = "active" | "maintenance" | "inactive";

// ฟังก์ชันในไฟล์นี้ใช้ฝั่ง browser (client component)
// - เรียกผ่าน /api ของหน้าเว็บ (rewrite ใน next.config.ts) cookie log in จึงไปด้วยเอง
// - หน้า server component ใช้ lib/server-api.ts แทน (ต้องส่ง cookie ต่อให้ API เอง)
export const API_BASE = "/api";

/** session หมดอายุ/ยังไม่ log in: กลับไปหน้า log in */
function handleUnauthorized(res: Response) {
  if (res.status === 401 && typeof window !== "undefined") {
    window.location.replace("/login");
  }
}

async function request<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  handleUnauthorized(res);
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
    res = await fetch(`${API_BASE}${path}`, {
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
  handleUnauthorized(res);
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.message ?? "บันทึกไม่สำเร็จ");
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** คอมประกอบ: ประเภท "Computer PC" (ไม่สนตัวพิมพ์เล็ก-ใหญ่และช่องว่าง) */
export const isComputerPc = (deviceType: string | null | undefined) =>
  (deviceType ?? "").trim().replace(/\s+/g, " ").toLowerCase() === "computer pc";

/**
 * ชื่ออุปกรณ์อัตโนมัติ
 * 1. มีทั้งยี่ห้อและรุ่น   → "ยี่ห้อ รุ่น" (ทุกประเภท)
 * 2. คอมประกอบ (Computer PC) ที่ยี่ห้อ/รุ่นไม่ครบ → เลข TeamViewer (ไม่มีเลข TeamViewer ใช้ข้อ 3)
 * 3. มีไม่ครบ           → Serial
 * 4. ไม่มี Serial        → ยี่ห้อหรือรุ่นที่มี แล้วค่อยใช้ชื่อประเภท
 * ชื่อเก็บแบบไม่เข้ารหัสและทุกแผนกเห็น: คอมประกอบที่ใช้เลข TeamViewer เป็นชื่อ ทุกคนจึงเห็นเลขนี้ (ผู้ใช้ตัดสินใจแล้ว)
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
  const teamviewer = d.teamview_id?.trim() ?? "";

  if (brand && model) return `${brand} ${model}`;
  if (teamviewer && isComputerPc(d.device_type)) return teamviewer;
  return serial || brand || model || d.device_type;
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
// ไม่มีช่องรูปใบรับแล้ว: ใบเบิกแบบใหม่รวมส่วนรับมอบไว้ในใบเดียว
export const PICTURE_SLOTS = [
  { key: "requisitionForm", label: "รูปใบเบิกอุปกรณ์" },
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
export const fileUrl = (filePath: string) => `${API_BASE}${filePath}`;

/** ชื่อไฟล์จาก file_path สำหรับแสดงในฟอร์มแก้ไข */
export const fileNameOf = (filePath: string) =>
  filePath.slice(filePath.lastIndexOf("/") + 1);

export const getDevicePictures = (deviceId: number) =>
  request<DevicePicture[]>(`/devices/${deviceId}/pictures`);

/** ช่องสเปคที่แก้ได้ตอนอนุมัติใบอัพเกรด (ตรงกับ SPEC_FIELDS ใน API) */
export type SpecField = "cpu" | "vga" | "ram" | "hdd" | "monitor";

/** ประวัติการขออัพเกรดของอุปกรณ์ 1 ใบ + สเปคที่เปลี่ยนตอนอนุมัติ */
/** ประวัติอัพเกรดและแจ้งซ่อมของเครื่อง */
export type DeviceUpgradeHistory = {
  id: number;
  request_no: string;
  request_type: "UPGRADE" | "REPAIR";
  repair_accepted_at: string | null;
  requester_name: string;
  employee_code: string;
  status: RequestStatus;
  details: string | null;
  receipt_upgrade_items: string | null;
  receipt_accessories: Accessory[];
  review_note: string | null;
  reviewed_by_name: string | null;
  created_at: string;
  reviewed_at: string | null;
  changes: { field: SpecField; old_value: string | null; new_value: string | null }[];
};

/** IT เห็นทุกใบที่ไม่ได้ยกเลิก แผนกอื่นเห็นเฉพาะที่อนุมัติแล้ว */
export const getDeviceUpgrades = (deviceId: number) =>
  request<DeviceUpgradeHistory[]>(`/devices/${deviceId}/upgrades`);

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
    res = await fetch(`${API_BASE}/devices/${deviceId}/pictures`, {
      method: "POST",
      body,
    });
  } catch {
    throw new Error("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
  }
  handleUnauthorized(res);
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.message ?? "อัปโหลดรูปไม่สำเร็จ");
  }
}

export type EmployeeInput = Partial<
  Omit<Employee, "id" | "device_count" | "line_linked">
>;

/** ประวัติการเปลี่ยนกำหนดคืนของการยืม */
export type DueChange = {
  id: number;
  old_due: string;
  new_due: string;
  reason: string;
  changed_by_name: string | null;
  /** YYYY-MM-DD HH:mm */
  changed_at: string;
};

export const getDueChanges = (assignmentId: number) =>
  request<DueChange[]>(`/assignments/${assignmentId}/due-changes`);

/** IT เปลี่ยนกำหนดคืนของการยืมที่ยังไม่คืน (ต้องมีเหตุผล) */
export const updateDueDate = (assignmentId: number, dueDate: string, reason: string) =>
  send<DeviceAssignmentRow>("PATCH", `/assignments/${assignmentId}/due-date`, {
    due_date: dueDate,
    reason,
  });

export type AssignmentInput = {
  device_id?: number;
  employee_id?: number;
  /** จับคู่กับไซต์งาน (แทน employee_id) */
  site_location?: string;
  site_spot?: string | null;
  site_requester?: string | null;
  /** รับคืนจากไซต์ทีละเครื่อง: สภาพตอนรับ */
  return_condition?: ReturnCondition;
  assigned_at?: string;
  returned_at?: string | null;
  note?: string | null;
  /** ตอนสร้าง: จับคู่จากใบเบิก/ยืมที่อนุมัติแล้ว (ใบยืม = API ตั้งกำหนดคืนให้) */
  request_id?: number | null;
  /** ตอนสร้างจากใบยืม: กำหนดคืนที่ IT แก้ (ไม่ส่ง = ใช้กำหนดคืนตามใบ) */
  due_date?: string | null;
};

// API คืนข้อมูลพนักงานโดยไม่มี device_count
export const createEmployee = (input: EmployeeInput) =>
  send<Omit<Employee, "device_count">>("POST", "/employees", input);
/** ผลการนำเข้าจาก Excel: skipped = มีในระบบแล้ว ไม่ได้เพิ่ม */
export type ImportSummary = { created: number; skipped: number };
export const importEmployees = (rows: EmployeeInput[]) =>
  send<ImportSummary>("POST", "/employees/import", { rows });
export const importDevices = (rows: DeviceInput[]) =>
  send<ImportSummary>("POST", "/devices/import", { rows });
export const updateEmployee = (id: number, input: EmployeeInput) =>
  send<Omit<Employee, "device_count">>("PATCH", `/employees/${id}`, input);
// อุปกรณ์ที่พนักงานถืออยู่ตอนนี้ (จาก GET /employees/:id)
export type HeldDevice = {
  assignment_id: number;
  asset_code: string | null;
  assigned_at: string;
  /** กำหนดคืน (เฉพาะการยืม) */
  due_date: string | null;
  device_id: number;
  device_name: string;
  device_type: DeviceType;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  teamview_id: string | null;
};
export const getEmployee = (id: number) =>
  request<
    Omit<Employee, "device_count"> & {
      line_display_name: string | null;
      line_linked_at: string | null;
      devices: HeldDevice[];
    }
  >(`/employees/${id}`);
/** ยกเลิกการผูก LINE ของพนักงาน (พนักงานจะถูก log out ทุกเครื่อง) */
export const unlinkEmployeeLine = (id: number) =>
  send<Omit<Employee, "device_count">>("DELETE", `/employees/${id}/line`);
// ลบถาวร: API ยอมเฉพาะพนักงานที่ออกแล้วและไม่มีประวัติการเบิก
export const deleteEmployee = (id: number) =>
  send<void>("DELETE", `/employees/${id}`);

export const createAssignment = (input: AssignmentInput) =>
  send<DeviceAssignmentRow>("POST", "/assignments", input);
export const updateAssignment = (id: number, input: AssignmentInput) =>
  send<DeviceAssignmentRow>("PATCH", `/assignments/${id}`, input);
/** รับคืนจากไซต์หลายเครื่องพร้อมกัน (ไม่มีคนเซ็น) คืนรายการที่บันทึกแล้ว */
export const returnFromSite = (input: {
  site_location: string;
  returned_at: string;
  items: { id: number; condition: ReturnCondition }[];
}) => send<DeviceAssignmentRow[]>("POST", "/assignments/site-return", input);

export const getSettings = () => request<SettingOption[]>("/settings");
export const createSetting = (input: {
  category: SettingCategory;
  value: string;
  spec_group?: SpecGroup | null;
  is_software?: boolean;
}) => send<SettingOption>("POST", "/settings", input);
export const updateSetting = (
  id: number,
  input: { value?: string; spec_group?: SpecGroup | null; is_software?: boolean; is_active?: boolean },
) => send<SettingOption>("PATCH", `/settings/${id}`, input);
export const deleteSetting = (id: number) =>
  send<void>("DELETE", `/settings/${id}`);

export const getEmployees = () => request<Employee[]>("/employees");
export const getDevices = () => request<Device[]>("/devices");
export const getAssignments = () =>
  request<DeviceAssignmentRow[]>("/assignments");

/* -------------------------------- log in -------------------------------- */

/** พนักงานที่ log in อยู่ */
export type CurrentUser = {
  id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  department: string | null;
  line_display_name: string | null;
  line_picture_url: string | null;
  /** แผนก IT: เพิ่ม/แก้ไข/ลบข้อมูลได้ แผนกอื่นดูได้อย่างเดียว */
  can_manage: boolean;
};

/** เริ่ม log in: ไปที่ URL นี้ทั้งหน้า (ไม่ใช่ fetch) API จะพาไปหน้า LINE */
export const LINE_LOGIN_URL = `${API_BASE}/auth/line/login`;

/** log in ด้วย LINE แล้วกลับไปหน้า next (เช่น หน้าที่สแกน QR ไว้) API รับเฉพาะ path ในเว็บนี้ */
export const lineLoginUrl = (next: string | null) =>
  next ? `${LINE_LOGIN_URL}?next=${encodeURIComponent(next)}` : LINE_LOGIN_URL;

/** ผลการสแกน QR ของเครื่อง (GET /devices/by-code/:code) ข้อมูลตามสิทธิ์ของคนสแกน */
export type DeviceScan = {
  /** it = แผนก IT, holder = คนที่ถือเครื่องนี้อยู่, other = พนักงานคนอื่น */
  role: "it" | "holder" | "other";
  device: Device;
  holder: {
    employee_code: string;
    first_name: string;
    last_name: string;
    department: string | null;
    assigned_at: string;
    due_date: string | null;
  } | null;
  /** อยู่ที่ไซต์งาน (ทุกคนเห็น) */
  site?: { location: string; spot: string | null; assigned_at: string } | null;
};

/** null = ยังไม่ log in (ไม่ redirect เอง ให้หน้าที่เรียกตัดสินใจ) */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const res = await fetch(`${API_BASE}/auth/me`, { cache: "no-store" });
  if (!res.ok) return null;
  return res.json() as Promise<CurrentUser>;
}

export const logout = () => send<void>("POST", "/auth/logout");

/** ทางเข้าพิเศษตอน dev (API ตั้ง DEV_LOGIN=true) */
export async function getDevLoginAvailable(): Promise<boolean> {
  const res = await fetch(`${API_BASE}/auth/dev-login`, { cache: "no-store" });
  if (!res.ok) return false;
  return ((await res.json()) as { available: boolean }).available;
}

/** เข้าเป็นพนักงาน IT ทดสอบ (dev) ได้ cookie session เหมือน log in ด้วย LINE */
export const devLogin = () => send<{ ok: boolean }>("POST", "/auth/dev-login");

/** ตั้งค่าระบบครั้งแรกได้ไหม (ยังไม่มีพนักงาน IT และตั้ง SETUP_CODE ไว้) */
export async function getSetupAvailable(): Promise<boolean> {
  const res = await fetch(`${API_BASE}/auth/setup`, { cache: "no-store" });
  if (!res.ok) return false;
  return ((await res.json()) as { available: boolean }).available;
}

/** สร้างพนักงาน IT คนแรกด้วยรหัสติดตั้ง สำเร็จแล้ว API ตั้ง cookie log in ให้เลย */
export const setupFirstManager = (input: {
  setup_code: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  phone: string;
}) => send<{ ok: true }>("POST", "/auth/setup", input);

/** บัญชี LINE ที่กำลังรอผูกกับพนักงาน (null = หมดเวลา ต้อง log in ใหม่) */
export type PendingLink = {
  display_name: string | null;
  picture_url: string | null;
  attempts_left: number;
};

export async function getPendingLink(): Promise<PendingLink | null> {
  const res = await fetch(`${API_BASE}/auth/link`, { cache: "no-store" });
  if (!res.ok) return null;
  return res.json() as Promise<PendingLink>;
}

/**
 * ผูก LINE กับพนักงานด้วยรหัสพนักงาน + เบอร์โทร สำเร็จแล้ว API ตั้ง cookie log in ให้เลย
 * ไม่ใช้ send() เพราะ 401 ที่นี่แปลว่าหมดเวลาผูก ต้องแสดงข้อความ ไม่ใช่ redirect
 */
export async function linkLineAccount(input: {
  employee_code: string;
  phone: string;
}) {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/auth/link`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    throw new Error("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
  }
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw Object.assign(new Error(err?.message ?? "ผูกบัญชีไม่สำเร็จ"), {
      // 401 = หมดเวลา, 429 = ผิดเกินจำนวนครั้ง: ทั้งสองแบบต้องกลับไป log in ด้วย LINE ใหม่
      restart: res.status === 401 || res.status === 429,
    });
  }
}

/* ---------------------------- แจ้งเตือนในเว็บ ---------------------------- */

export type AppNotification = {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  /** path ในเว็บที่กดแล้วไป */
  link: string | null;
  is_read: boolean;
  created_at: string;
};

/** แจ้งเตือนล่าสุด 30 รายการ + จำนวนที่ยังไม่อ่าน (API สร้างเตือนกำหนดคืนให้ตอนเรียก) */
export const getNotifications = () =>
  request<{ unread: number; items: AppNotification[] }>("/notifications");

/** อ่านแล้ว: ไม่ส่ง ids = อ่านทั้งหมด */
export const markNotificationsRead = (ids?: number[]) =>
  send<{ ok: true }>("POST", "/notifications/read", ids ? { ids } : {});

/* ---------------------------- ขอขยายเวลายืม ---------------------------- */

export type DueExtension = {
  id: number;
  assignment_id: number;
  employee_id: number;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  reason: string;
  review_note: string | null;
  reviewed_by_name: string | null;
  old_due: string;
  new_due: string;
  /** กำหนดคืนปัจจุบันของการยืม */
  current_due: string | null;
  reviewed_at: string | null;
  created_at: string;
  employee_code: string;
  employee_name: string;
  department: string | null;
  device_type: string;
  asset_code: string | null;
  brand: string | null;
  model: string | null;
};

export const requestExtension = (input: { assignment_id: number; new_due: string; reason: string }) =>
  send<DueExtension>("POST", "/extensions", input);
export const cancelExtension = (id: number) =>
  send<DueExtension>("POST", `/extensions/${id}/cancel`);
export const reviewExtension = (id: number, status: "APPROVED" | "REJECTED", note: string | null) =>
  send<DueExtension>("PATCH", `/extensions/${id}/review`, { status, note });

/* ---------------------------- ข้อมูลส่วนตัว ---------------------------- */

/** อุปกรณ์ที่พนักงานถืออยู่ พร้อมรายละเอียดและรูป (แสดงอย่างเดียว แก้ไม่ได้) */
export type ProfileDevice = Device & {
  assignment_id: number;
  assigned_at: string;
  assignment_note: string | null;
  /** ใบขอคืนที่ยังไม่จบของเครื่องนี้ (รออนุมัติ/รอ IT บันทึกคืน) ขอคืนซ้ำไม่ได้ */
  open_return_no: string | null;
  /** สถานะของใบขอคืนนั้น: PENDING = รออนุมัติ, APPROVED = รอ IT บันทึกคืน */
  open_return_status: "PENDING" | "APPROVED" | null;
  /** ใบขออัพเกรดเครื่องนี้ที่รออนุมัติ (ขอคืนไม่ได้จนกว่าจะยกเลิก) */
  open_upgrade_no: string | null;
  /** ใบโอนย้ายที่มีเครื่องนี้และรออนุมัติ (ขอคืน/อัพเกรด/โอนซ้ำไม่ได้) */
  open_transfer_no: string | null;
  /** กำหนดคืน (เฉพาะการยืม) */
  due_date: string | null;
  /** คำขอขยายเวลายืมที่รอ IT อยู่ */
  pending_extension_id: number | null;
  pending_extension_due: string | null;
  /** คำขอขยายเวลาครั้งล่าสุดไม่ได้รับอนุมัติ: เหตุผลจาก IT */
  extension_rejected_note: string | null;
  pictures: DevicePicture[];
};

/** ข้อมูลของพนักงานที่ log in อยู่ (GET /profile) */
export type Profile = {
  id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  department: string | null;
  location: string | null;
  email: string | null;
  phone: string | null;
  status: Employee["status"];
  line_display_name: string | null;
  line_picture_url: string | null;
  line_linked_at: string | null;
  created_at: string;
  devices: ProfileDevice[];
};

/** ช่องที่พนักงานแก้เองได้ (ช่องอื่น API ไม่รับ) */
export type ProfileInput = Partial<
  Pick<Profile, "first_name" | "last_name" | "location" | "email" | "phone">
>;

export const updateProfile = (input: ProfileInput) =>
  send<Profile>("PATCH", "/profile", input);

/** แจ้งเมนูผู้ใช้มุมขวาบนให้โหลดชื่อใหม่ หลังแก้ข้อมูลส่วนตัว */
export const CURRENT_USER_CHANGED = "current-user-changed";

/* ------------------------------ ใบขอเบิก ------------------------------ */

/** ประเภทคำขอ · REPAIR = แจ้งซ่อม (ไม่มีเอกสาร) · TRANSFER = โอนย้ายเครื่องที่ถืออยู่ให้พนักงานอื่น */
export type RequestType =
  "WITHDRAW" | "UPGRADE" | "BORROW" | "RETURN" | "TRANSFER" | "REPAIR";
/** ประเภทที่เลือกได้ในฟอร์มปัจจุบัน */
/** ประเภทที่เลือกได้ตอนส่งใบใหม่ (ทุกประเภท) */
export type NewRequestType = RequestType;
export type RequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

/** ใบเบิก/อัพเกรดคอมพิวเตอร์และอุปกรณ์ ข้อมูลผู้ขอเป็นค่า ณ วันที่ขอ */
export type DeviceRequest = {
  id: number;
  request_no: string;
  employee_id: number;
  requester_name: string;
  employee_code: string;
  department: string | null;
  /** ตำแหน่ง (ผู้ขอกรอกเองในใบ ใบเก่าก่อนมีช่องนี้เป็น null) */
  position: string | null;
  location: string | null;
  phone: string | null;
  email: string | null;
  request_type: RequestType;
  /** ประเภทอุปกรณ์ (ขออัพเกรด = ประเภทของอุปกรณ์ที่เลือก) */
  device_type: string;
  /** ขออัพเกรด: อุปกรณ์ที่ผู้ขอถืออยู่ (null = ใบประเภทอื่น / ใบอัพเกรดรุ่นก่อนเลือกอุปกรณ์) */
  upgrade_device_id: number | null;
  /** ขออัพเกรดอุปกรณ์ที่ไม่มีในรายชื่ออุปกรณ์: ชื่อ/S/N ที่ผู้ขอกรอกเอง */
  upgrade_device_name: string | null;
  upgrade_device_serial: string | null;
  /** ขอคืน: การจับคู่ที่ผู้ขอถืออยู่ตอนส่งใบ (ใช้หาว่ารอบันทึกคืนอยู่ไหม) */
  return_assignment_id: number | null;
  /** ใบโอนย้าย: ผู้รับโอน (ค่า ณ วันที่ขอ) null = ใบประเภทอื่น */
  transfer_to_id: number | null;
  transfer_to_name: string | null;
  transfer_to_code: string | null;
  transfer_to_department: string | null;
  /** ใบโอนย้าย: เครื่องที่โอน (ข้อมูลเครื่อง ณ ตอนส่งใบ item_no เริ่มที่ 1) */
  transfer_items: ReceiptItem[] | null;
  /**
   * อุปกรณ์ที่ขออัพเกรด: จากรายชื่ออุปกรณ์ (ข้อมูลปัจจุบัน) หรือที่ผู้ขอกรอกเอง (id = null)
   * null = ใบประเภทอื่น / อุปกรณ์ถูกลบไปแล้ว
   */
  upgrade_device: UpgradeDevice | null;
  /** จำนวน/วันที่ต้องการใช้งาน (ไม่บังคับ) กำหนดคืนเฉพาะคำขอยืม · null = ช่องในใบเว้นว่าง */
  quantity: number | null;
  needed_date: string | null;
  return_due: string | null;
  details: string | null;
  programs: string | null;
  status: RequestStatus;
  /** ผู้ขอยกเลิกเมื่อ YYYY-MM-DD HH:mm (null = ไม่ได้ยกเลิก) */
  cancelled_at: string | null;
  /** อัปโหลดใบเบิกที่เซ็นแล้วหรือยัง (เปิดไฟล์ด้วย signedDocumentUrl(id, "signed")) */
  has_signed: boolean;
  /** อัปโหลดใบที่เซ็นแล้วเมื่อ YYYY-MM-DD HH:mm */
  signed_uploaded_at: string | null;
  /** เจ้าหน้าที่ IT ที่อนุมัติ/ไม่อนุมัติ/ยกเลิก (null + CANCELLED = ผู้ขอยกเลิกเอง) */
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  /** เหตุผล/หมายเหตุจาก IT */
  review_note: string | null;
  /** IT ออกใบเบิกเมื่อ YYYY-MM-DD HH:mm (null = ยังไม่ออก ผู้ขอยังพิมพ์ไปเซ็นไม่ได้ / ใบเก่าที่ใช้ใบรับแยก) */
  issued_at: string | null;
  issued_by_name: string | null;
  /** อุปกรณ์ในคลังที่ IT เลือกใส่ใบเบิก (อ้างอิงเท่านั้น ไม่ได้จับคู่ให้) */
  receipt_device_id: number | null;
  /** รายละเอียดอุปกรณ์ที่ IT กรอกตอนออกใบเบิก (เบิก = อุปกรณ์, อัพเกรด = รายการอัพเกรด) */
  receipt_device_name: string | null;
  receipt_brand: string | null;
  receipt_model: string | null;
  receipt_serial: string | null;
  receipt_code: string | null;
  receipt_spec: string | null;
  /** ขอหลายเครื่อง: เครื่องที่ 2 เป็นต้นไปที่ IT เลือกจากคลังตอนออกใบ (null = ใบเครื่องเดียว) */
  receipt_items: ReceiptItem[] | null;
  /** อุปกรณ์เสริมที่ส่งมอบพร้อมเครื่อง (ติ๊กตอนออกใบเบิก) */
  receipt_accessories: Accessory[];
  /** ผลการรับมอบ (ใบคืน: IT ตรวจเครื่องที่ได้รับคืน) null = เว้นให้ติ๊กเองในใบ */
  receipt_result: ReceiptResult | null;
  receipt_upgrade_items: string | null;
  /** อัปโหลดใบรับที่เซ็นแล้วหรือยัง (เปิดไฟล์ด้วย signedDocumentUrl(id, "receipt")) */
  has_receipt: boolean;
  /** IT จับคู่/ดำเนินการเสร็จแล้ว เปลี่ยนไฟล์ที่เซ็นไม่ได้ */
  docs_locked: boolean;
  /** เปลี่ยนไฟล์ที่เซ็นแล้วไม่ได้อีก (ใบเบิก/ยืม: จับคู่ไปแล้วอย่างน้อย 1 เครื่อง) */
  file_locked: boolean;
  /** ผู้ขอ (IT) อนุมัติใบของตัวเอง */
  self_approved: boolean;
  /** IT อนุมัติใบโอนย้ายที่ตัวเองเป็นผู้รับโอน */
  recipient_approved: boolean;
  /** IT ปิดใบเก่าที่เอกสารที่เซ็นไม่ครบ (ยกเว้นเอกสาร) เมื่อ YYYY-MM-DD HH:mm (null = ไม่ได้ยกเว้น) */
  docs_waived_at: string | null;
  docs_waived_by_name: string | null;
  docs_waived_note: string | null;
  /** IT ขอให้อัปโหลดใบที่เซ็นใหม่ (ครั้งล่าสุด): เหตุผล ใครขอ เมื่อไร */
  reupload_note: string | null;
  reupload_by_name: string | null;
  reupload_at: string | null;
  /** แจ้งซ่อม: IT รับเรื่องแล้ว (null = ยังไม่รับ) */
  repair_accepted_at: string | null;
  repair_accepted_by_name: string | null;
  /** ใบคืนที่ IT ออกแทนพนักงาน: ชื่อ IT ที่ออก (null = ผู้ขอส่งเอง) IT อัปโหลดใบที่เซ็นแทนได้ */
  on_behalf_by_name: string | null;
  /** ใบคืน: วันที่ IT บันทึกคืนเครื่องของใบนี้แล้ว (null = ยังไม่คืน / ใบประเภทอื่น) */
  return_recorded_at: string | null;
  receipt_uploaded_at: string | null;
  /** YYYY-MM-DD HH:mm */
  created_at: string;
};

/**
 * อุปกรณ์ที่ขออัพเกรด (ข้อมูลปัจจุบันจากรายชื่ออุปกรณ์ รวมสเปคให้ IT แก้ตอนอนุมัติ)
 * id = null คือผู้ขอกรอกเอง ไม่มีในรายชื่อ (สเปคเป็น null)
 */
export type UpgradeDevice = Pick<
  Device,
  "device_type" | "device_name" | "brand" | "model" | "serial_number" | "teamview_id"
> & { id: number | null } & Partial<Record<SpecField, string | null>>;

/** ผู้ขอกรอกอุปกรณ์เอง (อุปกรณ์นอก/ตกหล่นจากการลงทะเบียน) */
export const isManualUpgradeDevice = (d: UpgradeDevice | null | undefined) =>
  !!d && d.id === null;

/** ชื่ออุปกรณ์ที่ขออัพเกรดพร้อม S/N เช่น "Dell Latitude 5440 (S/N ABC123)" */
export const upgradeDeviceText = (d: UpgradeDevice | null | undefined) => {
  if (!d) return "";
  const name = d.device_name?.trim() || getDeviceDisplayName(d);
  const serial = d.serial_number?.trim();
  return serial && serial !== name ? `${name} (S/N ${serial})` : name;
};

export type DeviceRequestInput = Pick<
  DeviceRequest,
  | "device_type"
  | "upgrade_device_id"
  | "upgrade_device_name"
  | "upgrade_device_serial"
  | "details"
  | "programs"
  | "quantity"
  | "needed_date"
  | "return_due"
> & {
  position: string | null;
  request_type: NewRequestType;
  /** ช่องข้อมูลผู้ขอที่ให้เว้นว่างในใบ (ผู้ขอเขียนเองด้วยมือ) */
  blank_fields?: BlankableRequestField[];
  /** ใบโอนย้าย: ผู้รับโอน และเครื่องที่ผู้ขอถืออยู่ที่จะโอน */
  transfer_to_id?: number | null;
  transfer_device_ids?: number[];
};

/** ช่องข้อมูลผู้ขอที่เลือกเว้นว่างได้ (ชื่อและรหัสพนักงานต้องมีเสมอ) */
export type BlankableRequestField = "department" | "location" | "phone";

/** ส่งใบขอเบิกของผู้ใช้ที่ log in อยู่ */
export const createDeviceRequest = (input: DeviceRequestInput) =>
  send<DeviceRequest>("POST", "/requests", input);

/** ผู้ขอยกเลิกใบของตัวเอง (เฉพาะใบที่ยังรออนุมัติ) ใบยังเก็บไว้ในระบบ */
export const cancelDeviceRequest = (id: number) =>
  send<DeviceRequest>("POST", `/requests/${id}/cancel`);

/** ชนิดและขนาดไฟล์ใบที่เซ็นแล้ว (ต้องตรงกับ API) */
export const SIGNED_DOC_ACCEPT = "application/pdf,image/jpeg,image/png";
export const SIGNED_DOC_MAX_MB = 8;

/** ไฟล์ที่เซ็นแล้ว: signed = ใบเบิก, receipt = ใบรับ (อัปโหลดได้หลังอนุมัติ) */
export type SignedKind = "signed" | "receipt";

/** URL เปิดไฟล์ที่เซ็นแล้ว (API ตรวจว่าเป็นผู้ขอหรือแผนก IT) */
export const signedDocumentUrl = (id: number, kind: SignedKind = "signed") =>
  `${API_BASE}/requests/${id}/${kind}`;

/** ผู้ขออัปโหลดใบเบิก/ใบรับที่เซ็นแล้ว ส่งให้ IT (อัปโหลดใหม่ = แทนไฟล์เดิม) */
export async function uploadSignedDocument(
  id: number,
  file: File,
  kind: SignedKind = "signed",
): Promise<DeviceRequest> {
  const body = new FormData();
  body.append("file", file);
  let res: Response;
  try {
    // ไม่ต้องตั้ง Content-Type เอง browser จะใส่ boundary ของ multipart ให้
    res = await fetch(signedDocumentUrl(id, kind), { method: "POST", body });
  } catch {
    throw new Error("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
  }
  handleUnauthorized(res);
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.message ?? "อัปโหลดไม่สำเร็จ");
  }
  return res.json() as Promise<DeviceRequest>;
}

export type ReviewStatus = "APPROVED" | "REJECTED";

/** รายละเอียดอุปกรณ์ที่ IT กรอกตอนออกใบเบิก */
export type ReceiptInput = Pick<
  DeviceRequest,
  | "receipt_device_name"
  | "receipt_brand"
  | "receipt_model"
  | "receipt_serial"
  | "receipt_code"
  | "receipt_spec"
  | "receipt_upgrade_items"
>;

/** อุปกรณ์เสริมในส่วนรับมอบของใบเบิก */
export type Accessory = "ADAPTER" | "MOUSE" | "KEYBOARD" | "BAG";

/** เครื่องเพิ่มในใบที่ขอหลายเครื่อง (ข้อมูลเครื่อง ณ ตอนออกใบ) */
export type ReceiptItem = {
  /** ลำดับเครื่องในใบ เริ่มที่ 2 (เครื่องที่ 1 = ช่อง receipt_*) */
  item_no: number;
  device_id: number;
  device_name: string | null;
  brand: string | null;
  model: string | null;
  serial: string | null;
  code: string | null;
  /** สเปคย่อ (CPU, การ์ดจอ, RAM, ดิสก์) */
  spec: string | null;
};

/** เพดานจำนวนเครื่องต่อใบ กันค่าผิดปกติเท่านั้น ไม่แสดงในฟอร์ม (ตรงกับ MAX_QUANTITY ของ API) */
export const MAX_QUANTITY = 1000;

/** เครื่องทั้งหมดในใบที่ IT เลือกจากคลัง (เครื่องแรก + เครื่องเพิ่ม) */
export const requestDeviceIds = (r: Pick<DeviceRequest, "receipt_device_id" | "receipt_items">) =>
  r.receipt_device_id
    ? [r.receipt_device_id, ...(r.receipt_items ?? []).map((i) => i.device_id)]
    : [];

/** ช่อง "ผลการรับมอบ" ในใบ: ครบถ้วน / ไม่ครบ / พบปัญหา */
export type ReceiptResult = "COMPLETE" | "INCOMPLETE" | "PROBLEM";

/** แผนก IT ออกใบเบิก: ใส่รายละเอียดอุปกรณ์ (แก้ซ้ำได้จนกว่าผู้ขอจะอัปโหลดใบที่เซ็น) */
export const issueDeviceRequest = (
  id: number,
  detail: ReceiptInput & {
    receipt_device_id: number | null;
    /** ขอหลายเครื่อง: เครื่องที่ 2 เป็นต้นไป */
    receipt_items?: { device_id: number }[];
    receipt_accessories: Accessory[];
    receipt_result?: ReceiptResult | null;
  },
) => send<DeviceRequest>("PATCH", `/requests/${id}/issue`, detail);

/**
 * แผนก IT: อนุมัติ (ต้องออกใบแล้วและผู้ขออัปโหลดใบที่เซ็นแล้ว) / ไม่อนุมัติ (ต้องมีเหตุผล)
 * ยกเลิกได้เฉพาะผู้ขอ
 */
/** deviceSpecs: อนุมัติใบอัพเกรด = สเปคใหม่ของเครื่อง (ไม่ส่ง = ไม่แตะ, ค่าว่าง = ล้างค่า) */
/** returnOptions: อนุมัติใบคืน = บันทึกรับคืนเลย (วันที่คืน ไม่ส่ง = วันนี้) / เปลี่ยนเครื่องเป็นส่งซ่อม */
export const reviewDeviceRequest = (
  id: number,
  status: ReviewStatus,
  note: string | null,
  deviceSpecs?: Partial<Record<SpecField, string | null>>,
  returnOptions?: {
    return_now?: boolean;
    returned_at?: string;
    mark_repair?: boolean;
    /** ปิดใบแจ้งซ่อม: เครื่องกลับมาพร้อมใช้ */
    device_available?: boolean;
  },
) =>
  send<DeviceRequest>("PATCH", `/requests/${id}/review`, {
    status,
    note,
    ...(deviceSpecs ? { device_specs: deviceSpecs } : {}),
    ...returnOptions,
  });

/** IT ขอให้ผู้ขออัปโหลดใบที่เซ็นใหม่ (ต้องมีเหตุผล) ไฟล์เดิมถูกลบ ใบกลับไปขั้นรอผู้ขอเซ็น */
export const requestReupload = (id: number, note: string) =>
  send<DeviceRequest>("PATCH", `/requests/${id}/request-reupload`, { note });

/** IT รับเรื่องแจ้งซ่อม markRepair = เปลี่ยนเครื่องเป็นส่งซ่อม */
export const acceptRepair = (id: number, markRepair: boolean) =>
  send<DeviceRequest>("PATCH", `/requests/${id}/repair-accept`, { mark_repair: markRepair });

/** แจ้งซ่อมจากหน้าสแกน QR: คนถือ = ใบของตัวเอง · IT = ใบของคนถือ (หรือในชื่อ IT ถ้าเครื่องว่าง) */
export const createRepairByDevice = (deviceId: number, details: string) =>
  send<DeviceRequest>("POST", "/requests/repair-by-device", { device_id: deviceId, details });

/** IT ออกใบคืนแทนพนักงาน (ลาออก / log in ไม่ได้) ใบละ 1 เครื่อง */
export const createReturnOnBehalf = (input: {
  employee_id: number;
  device_id: number;
  return_due?: string | null;
  details?: string | null;
}) => send<DeviceRequest>("POST", "/requests/on-behalf", input);

/** IT ออกใบโอนย้ายแทนผู้ถือเครื่อง (ใบละหลายเครื่องได้ ไม่รวมเครื่องยืม) */
export const createTransferOnBehalf = (input: {
  employee_id: number;
  transfer_to_id: number;
  device_ids: number[];
  details: string;
}) => send<DeviceRequest>("POST", "/requests/transfer-on-behalf", input);

/** ผู้รับโอน เช่น "สมชาย ใจดี (EMP002)" */
export const transferToText = (r: Pick<DeviceRequest, "transfer_to_name" | "transfer_to_code">) =>
  r.transfer_to_name
    ? `${r.transfer_to_name}${r.transfer_to_code ? ` (${r.transfer_to_code})` : ""}`
    : "";

/** IT ยกเลิกใบเบิก/ยืมที่อนุมัติแล้วแต่ยังไม่จับคู่ (ต้องมีเหตุผล) ปล่อยเครื่องที่จองไว้ */
export const revokeDeviceRequest = (id: number, note: string) =>
  send<DeviceRequest>("PATCH", `/requests/${id}/revoke`, { note });

/** IT ปิดใบเก่าที่อนุมัติแล้วแต่เอกสารที่เซ็นไม่ครบ (ต้องมีเหตุผล) */
export const waiveRequestDocs = (id: number, note: string) =>
  send<DeviceRequest>("PATCH", `/requests/${id}/waive-docs`, { note });

/* ---------------------------- บันทึกการใช้งาน ---------------------------- */

export type ActivityAction = "LOGIN" | "LOGOUT" | "CREATE" | "UPDATE" | "DELETE" | "VIEW";

export type ActivityLog = {
  id: number;
  employee_id: number | null;
  employee_code: string | null;
  employee_name: string | null;
  action: ActivityAction;
  description: string;
  method: string | null;
  path: string | null;
  /** 4xx/5xx = ทำไม่สำเร็จ (null = log in/out) */
  status_code: number | null;
  ip: string | null;
  user_agent: string | null;
  /** YYYY-MM-DD HH:mm:ss */
  created_at: string;
};

export type ActivityFilter = {
  q?: string;
  action?: ActivityAction;
  /** YYYY-MM-DD */
  from?: string;
  to?: string;
  /** true = เฉพาะที่ไม่สำเร็จ */
  failed?: boolean;
};

export type ActivityPage = {
  rows: ActivityLog[];
  total: number;
  page: number;
  page_size: number;
  /** export: มีมากกว่าที่ส่งมา (ถูกตัดที่เพดาน) */
  truncated: boolean;
};

const activityQuery = (f: ActivityFilter, extra: Record<string, string>) => {
  const p = new URLSearchParams(extra);
  if (f.q?.trim()) p.set("q", f.q.trim());
  if (f.action) p.set("action", f.action);
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (f.failed) p.set("failed", "true");
  return p.toString();
};

/** บันทึกการใช้งาน (เฉพาะ IT) แบ่งหน้าที่ API ใหม่สุดก่อน */
export const getActivityLogs = (f: ActivityFilter, page: number, pageSize: number) =>
  request<ActivityPage>(
    `/activity?${activityQuery(f, { page: String(page), page_size: String(pageSize) })}`,
  );

/** ทุกแถวที่ตรงตัวกรอง (สำหรับ export มีเพดานที่ API) */
export const getAllActivityLogs = (f: ActivityFilter) =>
  request<ActivityPage>(`/activity?${activityQuery(f, { all: "true" })}`);
