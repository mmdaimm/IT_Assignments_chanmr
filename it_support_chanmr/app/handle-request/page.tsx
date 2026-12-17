import { Suspense } from "react";
import { getAssignments, getCanManage, getDeviceRequests, getDevices } from "@/lib/server-api";
import { REVIEW_OPEN_TO_ALL } from "@/lib/constants";
import { NoPermission } from "../components/no-permission";
import { HandleRequestsView } from "./handle-requests-view";

async function HandleRequestsData() {
  // เฉพาะแผนก IT (API ก็ไม่ให้แผนกอื่นอนุมัติ/ยกเลิกแทนอยู่แล้ว)
  // ตอนนี้เปิดให้ทุกแผนกชั่วคราว (REVIEW_OPEN_TO_ALL)
  if (!REVIEW_OPEN_TO_ALL && !(await getCanManage())) {
    return <NoPermission title="ไม่มีสิทธิ์เข้าหน้าจัดการใบเบิกอุปกรณ์" />;
  }
  // แผนก IT (หรือทุกคนตอนเปิดชั่วคราว) ได้ใบขอเบิกของทุกคน
  const [requests, devices, assignments] = await Promise.all([
    getDeviceRequests(),
    getDevices(),
    getAssignments(),
  ]);
  // อุปกรณ์ว่างให้เลือกใส่ใบรับ: สถานะใช้งานได้ และไม่ได้ถูกจับคู่อยู่ (คืนแล้ว = ว่าง)
  const inUse = new Set(assignments.filter((a) => a.returned_at === null).map((a) => a.device_id));
  const freeDevices = devices.filter((d) => d.status === "AVAILABLE" && !inUse.has(d.id));
  return <HandleRequestsView requests={requests} freeDevices={freeDevices} />;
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
