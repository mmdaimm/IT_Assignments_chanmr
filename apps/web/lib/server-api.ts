// ดึงข้อมูลจาก API ใน server component (page.tsx)
// ต่างจาก lib/api.ts ตรงที่ต้องส่ง cookie log in ของผู้ใช้ต่อให้ API เอง
// และเรียก API ตรง (API_URL) ไม่ผ่าน /api
import { cookies } from "next/headers";
import { AUTH_ENABLED } from "@/lib/auth-flag";
import { redirect } from "next/navigation";
import type {
  ActivityPage,
  Device,
  DeviceAssignmentRow,
  Employee,
  CurrentUser,
  DeviceRequest,
  DueExtension,
  Profile,
  SettingOption,
} from "@/lib/api";

const API_URL = process.env.API_URL ?? "http://localhost:4000";

async function serverGet<T>(path: string): Promise<T> {
  const sid = (await cookies()).get("sid")?.value;
  const res = await fetch(`${API_URL}${path}`, {
    cache: "no-store",
    headers: sid ? { cookie: `sid=${sid}` } : undefined,
  });
  // ยังไม่ log in / session หมดอายุ
  if (res.status === 401) redirect("/login");
  if (!res.ok) throw new Error(`เรียก API ไม่สำเร็จ (${res.status}) ${path}`);
  return res.json() as Promise<T>;
}

export const getEmployees = () => serverGet<Employee[]>("/employees");
export const getDevices = () => serverGet<Device[]>("/devices");
export const getAssignments = () => serverGet<DeviceAssignmentRow[]>("/assignments");
export const getSettings = () => serverGet<SettingOption[]>("/settings");
export const getProfile = () => serverGet<Profile>("/profile");
export const getPendingExtensions = () => serverGet<DueExtension[]>("/extensions?status=PENDING");
/** คำขอขยายเวลาล่าสุดทุกสถานะ (API ส่งให้ไม่เกิน 200 รายการล่าสุด) */
export const getRecentExtensions = () => serverGet<DueExtension[]>("/extensions");

/**
 * ผู้ใช้ที่ log in อยู่เพิ่ม/แก้ไข/ลบข้อมูลได้ไหม (เฉพาะแผนก IT)
 * ใช้ซ่อนปุ่มในหน้าเว็บเท่านั้น API ตรวจสิทธิ์เองทุก request อยู่แล้ว
 * ปิดระบบ log in อยู่ = ทุกคนแก้ได้ (เหมือน API)
 */
export async function getCanManage(): Promise<boolean> {
  if (!AUTH_ENABLED) return true;
  const sid = (await cookies()).get("sid")?.value;
  const res = await fetch(`${API_URL}/auth/me`, {
    cache: "no-store",
    headers: sid ? { cookie: `sid=${sid}` } : undefined,
  });
  if (res.status === 401) redirect("/login");
  if (!res.ok) return false;
  const me = (await res.json()) as CurrentUser;
  return me.can_manage === true;
}

/** ใบขอเบิก: IT เห็นทุกใบ แผนกอื่นเห็นเฉพาะของตัวเอง (API กรองให้) */
export const getDeviceRequests = () => serverGet<DeviceRequest[]>("/requests");

/** ใบขอเบิกใบเดียว null = ไม่พบหรือไม่ใช่ของผู้ใช้คนนี้ */
export async function getDeviceRequest(id: number): Promise<DeviceRequest | null> {
  const sid = (await cookies()).get("sid")?.value;
  const res = await fetch(`${API_URL}/requests/${id}`, {
    cache: "no-store",
    headers: sid ? { cookie: `sid=${sid}` } : undefined,
  });
  if (res.status === 401) redirect("/login");
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`เรียก API ไม่สำเร็จ (${res.status}) /requests/${id}`);
  return res.json() as Promise<DeviceRequest>;
}

/** บันทึกการใช้งานหน้าแรก (เฉพาะ IT: แผนกอื่น API ตอบ 403) */
export const getActivityFirstPage = (pageSize: number) =>
  serverGet<ActivityPage>(`/activity?page=1&page_size=${pageSize}`);
