import { Suspense } from "react";
import {
  getAssignments,
  getCanManage,
  getDeviceRequests,
  getDevices,
  getEmployees,
  getSettings,
} from "@/lib/server-api";
import { NoPermission } from "@/components/ui/no-permission";
import { PairingView } from "@/features/pairing/pairing-view";

async function PairingData() {
  // หน้านี้มีแต่การจับคู่ (แก้ข้อมูล) แผนกอื่นที่ไม่ใช่ IT ใช้ไม่ได้ จึงไม่ต้องโหลดข้อมูลอื่น
  if (!(await getCanManage())) {
    return (
      <NoPermission title="ไม่มีสิทธิ์จับคู่อุปกรณ์">
        การจับคู่อุปกรณ์ทำได้เฉพาะแผนก IT ดูรายการที่จับคู่แล้วได้ที่หน้า
        &quot;รายการจับคู่อุปกรณ์&quot;
      </NoPermission>
    );
  }

  const [employees, devices, assignments, requests, settings] = await Promise.all([
    getEmployees(),
    getDevices(),
    getAssignments(),
    getDeviceRequests(),
    getSettings(),
  ]);
  // ใบเบิก/ยืมที่อนุมัติแล้วและ IT เลือกอุปกรณ์จากคลังไว้ ขึ้นในตารางรอจับคู่ให้อัตโนมัติ
  const approvedRequests = requests.filter(
    (r) =>
      r.status === "APPROVED" &&
      r.receipt_device_id &&
      r.request_type !== "RETURN",
  );
  // ใบขอคืนที่อนุมัติแล้ว รอ IT กดบันทึกคืน
  const returnRequests = requests.filter(
    (r) => r.status === "APPROVED" && r.request_type === "RETURN",
  );

  return (
    <PairingView
      employees={employees}
      devices={devices}
      assignments={assignments}
      approvedRequests={approvedRequests}
      returnRequests={returnRequests}
      settings={settings}
    />
  );
}

export default function PairingPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-muted-foreground">กำลังโหลดข้อมูล...</p>
      }
    >
      <PairingData />
    </Suspense>
  );
}
