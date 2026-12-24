import { Suspense } from "react";
import { getAssignments, getCanManage, getEmployees, getSettings } from "@/lib/server-api";
import { MatchedView } from "@/features/matched/matched-view";

async function AssignmentsData() {
  const [assignments, settings, canManage] = await Promise.all([
    getAssignments(),
    getSettings(),
    getCanManage(),
  ]);
  // IT แก้ผู้ร้องขอของไซต์งานได้ (เลือกจากรายชื่อพนักงาน) แผนกอื่นไม่ต้องโหลด
  const employees = canManage ? await getEmployees() : [];
  return (
    <MatchedView deviceAssign={assignments} settings={settings} canManage={canManage} employees={employees} />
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
