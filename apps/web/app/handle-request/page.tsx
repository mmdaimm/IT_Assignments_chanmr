import { Suspense } from "react";
import {
  getAssignments,
  getCanManage,
  getDeviceRequests,
  getDevices,
  getSettings,
} from "@/lib/server-api";
import { NoPermission } from "@/components/ui/no-permission";
import { HandleRequestsView } from "@/features/request-handling/handle-requests-view";

async function HandleRequestsData() {
  // เฉพาะแผนก IT (API ก็ไม่ให้แผนกอื่นเห็นใบของคนอื่นหรืออนุมัติอยู่แล้ว)
  if (!(await getCanManage())) {
    return <NoPermission title="ไม่มีสิทธิ์เข้าหน้าจัดการใบเบิกอุปกรณ์" />;
  }
  // แผนก IT ได้ใบขอเบิกของทุกคน
  const [requests, devices, assignments, settings] = await Promise.all([
    getDeviceRequests(),
    getDevices(),
    getAssignments(),
    getSettings(),
  ]);
  // อุปกรณ์ว่างให้เลือกใส่ใบเบิก: สถานะใช้งานได้ และไม่ได้ถูกจับคู่อยู่ (คืนแล้ว = ว่าง)
  const inUse = new Set(assignments.filter((a) => a.returned_at === null).map((a) => a.device_id));
  const freeDevices = devices.filter((d) => d.status === "AVAILABLE" && !inUse.has(d.id));
  return (
    <HandleRequestsView requests={requests} freeDevices={freeDevices} settings={settings} />
  );
}

export default function HandleRequestsPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">กำลังโหลด...</p>}
    >
      <HandleRequestsData />
    </Suspense>
  );
}
