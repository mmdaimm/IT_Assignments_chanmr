// ดึงข้อมูลจาก API ใน server component (page.tsx)
// ต่างจาก lib/api.ts ตรงที่ต้องส่ง cookie log in ของผู้ใช้ต่อให้ API เอง
// และเรียก API ตรง (API_URL) ไม่ผ่าน /api
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type {
  Device,
  DeviceAssignmentRow,
  Employee,
  Profile,
  SettingOption,
} from "./api";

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
