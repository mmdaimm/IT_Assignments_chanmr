import { Suspense } from "react";
import { getAssignments, getDevices, getEmployees } from "@/lib/server-api";
import { PairingView } from "./pairing-view";

async function PairingData() {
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
