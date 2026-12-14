import { Suspense } from 'react';
import { getAssignments } from '@/lib/api';
import { MatchedView } from './matched-view';

async function AssignmentsData() {
  const assignments = await getAssignments();
  return <MatchedView deviceAssign={assignments} />;
}

export default function MatchedPage() {
  return (
      <Suspense fallback={<p className="text-sm text-muted-foreground">กำลังโหลด...</p>}>
        <AssignmentsData />
      </Suspense>
  );
}