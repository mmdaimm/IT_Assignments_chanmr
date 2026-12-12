import { Suspense } from 'react';
import { getEmployees } from '@/lib/api';
import { EmployeesView } from './employees-view';

async function EmployeesData() {
  const employees = await getEmployees();
  return <EmployeesView employees={employees} />;
}

export default function EmployeesPage() {
  return (
    <main className="p-6">
      <h1 className="mb-4 text-2xl font-bold">รายชื่อพนักงาน</h1>
      <Suspense fallback={<p>กำลังโหลด...</p>}>
        <EmployeesData />
      </Suspense>
    </main>
  );
}