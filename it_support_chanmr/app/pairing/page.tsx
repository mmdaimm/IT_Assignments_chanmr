import { Suspense } from "react";
import {
  getAssignments,
  getCanManage,
  getDevices,
  getEmployees,
} from "@/lib/server-api";
import { NoPermission } from "../components/no-permission";
import { PairingView } from "./pairing-view";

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

  const [employees, devices, assignments] = await Promise.all([
    getEmployees(),
    getDevices(),
    getAssignments(),
  ]);

  return (
    <PairingView
      employees={employees}
      devices={devices}
      assignments={assignments}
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
