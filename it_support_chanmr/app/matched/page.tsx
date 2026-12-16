import { Suspense } from "react";
import { getAssignments, getSettings } from "@/lib/server-api";
import { MatchedView } from "./matched-view";

async function AssignmentsData() {
  const [assignments, settings] = await Promise.all([
    getAssignments(),
    getSettings(),
  ]);
  return <MatchedView deviceAssign={assignments} settings={settings} />;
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
