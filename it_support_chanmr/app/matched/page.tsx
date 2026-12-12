import { Suspense } from 'react';
import { getAssignments } from '@/lib/api';
import { MatchedView } from './matched-view';

async function AssignmentsData() {
  const assignments = await getAssignments();
  return <MatchedView deviceAssign={assignments} />;
}

export default function MatchedPage() {
  return (
    <main className="p-6">
      <h1 className="mb-4 text-2xl font-bold">รายการเบิก-จ่ายอุปกรณ์</h1>
      <Suspense fallback={<p>กำลังโหลด...</p>}>
        <AssignmentsData />
      </Suspense>
    </main>
  );
}