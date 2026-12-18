import { Suspense } from "react";
import { getAssignments, getCanManage, getSettings } from "@/lib/server-api";
import { MatchedView } from "@/features/matched/matched-view";

async function AssignmentsData() {
  const [assignments, settings, canManage] = await Promise.all([
    getAssignments(),
    getSettings(),
    getCanManage(),
  ]);
  return <MatchedView deviceAssign={assignments} settings={settings} canManage={canManage} />;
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
