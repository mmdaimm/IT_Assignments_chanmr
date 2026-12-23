import { Suspense } from "react";
import {
  getAssignments,
  getCanManage,
  getDeviceRequests,
  getDevices,
  getPendingExtensions,
  getRecentExtensions,
  getSettings,
} from "@/lib/server-api";
import { NoPermission } from "@/components/ui/no-permission";
import { HandleRequestsView } from "@/features/request-handling/handle-requests-view";

async function HandleRequestsData({
  searchParams,
}: {
  searchParams: PageProps<"/handle-request">["searchParams"];
}) {
  // เฉพาะแผนก IT (API ก็ไม่ให้แผนกอื่นเห็นใบของคนอื่นหรืออนุมัติอยู่แล้ว)
  if (!(await getCanManage())) {
    return <NoPermission title="ไม่มีสิทธิ์เข้าหน้าจัดการใบขออุปกรณ์" />;
  }
  // แผนก IT ได้ใบขอเบิกของทุกคน
  // ?return_for=id มาจากหน้าพนักงาน (เพิ่งเปลี่ยนเป็นออกแล้ว): เปิดหน้าต่างออกใบคืนแทนให้เลย
  const { return_for: returnFor } = await searchParams;
  const [requests, devices, assignments, settings, pendingExtensions, recentExtensions] = await Promise.all([
    getDeviceRequests(),
    getDevices(),
    getAssignments(),
    getSettings(),
    getPendingExtensions(),
    getRecentExtensions(),
  ]);
  // คำขอที่รอ IT ต้องครบทุกรายการ ส่วนที่จบแล้วแสดงเฉพาะล่าสุด
  const extensions = [
    ...pendingExtensions,
    ...recentExtensions.filter((x) => !pendingExtensions.some((p) => p.id === x.id)),
  ];
  // อุปกรณ์ว่างให้เลือกใส่ใบเบิก: สถานะใช้งานได้ และไม่ได้ถูกจับคู่อยู่ (คืนแล้ว = ว่าง)
  const inUse = new Set(assignments.filter((a) => a.returned_at === null).map((a) => a.device_id));
  const freeDevices = devices.filter((d) => d.status === "AVAILABLE" && !inUse.has(d.id));
  return (
    <HandleRequestsView
      requests={requests}
      extensions={extensions}
      freeDevices={freeDevices}
      settings={settings}
      returnForId={typeof returnFor === "string" && /^\d+$/.test(returnFor) ? Number(returnFor) : undefined}
    />
  );
}

export default function HandleRequestsPage({ searchParams }: PageProps<"/handle-request">) {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">กำลังโหลด...</p>}
    >
      <HandleRequestsData searchParams={searchParams} />
    </Suspense>
  );
}
