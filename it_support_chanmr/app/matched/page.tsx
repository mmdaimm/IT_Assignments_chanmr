import { Suspense } from "react";
import {
  getAssignments,
  getDevices,
  getEmployees,
  getSettings,
} from "@/lib/api";
import { MatchedView } from "./matched-view";

async function AssignmentsData() {
  const [assignments, devices, employees, settings] = await Promise.all([
    getAssignments(),
    getDevices(),
    getEmployees(),
    getSettings(),
  ]);
  return (
    <MatchedView
      deviceAssign={assignments}
      devices={devices}
      employees={employees}
      settings={settings}
      hideEdit
    />
  );
}

export default function MatchedPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">กำลังโหลด...</p>}
    >
      <AssignmentsData />
    </Suspense>
  );
}
