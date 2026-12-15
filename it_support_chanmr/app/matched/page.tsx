import { Suspense } from 'react';
import { 
  getAssignments, 
  getDevices, 
  getEmployees 
} from '@/lib/api';
import { MatchedView } from './matched-view';

async function AssignmentsData() {
  const [assignments, devices, employees] = await Promise.all([
    getAssignments(),
    getDevices(),
    getEmployees(),
  ]);
  return (
    <MatchedView
      deviceAssign={assignments}
      devices={devices}
      employees={employees}
      hideEdit
    />
  );
}

export default function MatchedPage() {
  return (
      <Suspense fallback={<p className="text-sm text-muted-foreground">กำลังโหลด...</p>}>
        <AssignmentsData />
      </Suspense>
  );
}