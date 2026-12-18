import { Suspense } from "react";
import { getCanManage, getEmployees, getSettings } from "@/lib/server-api";
import { EmployeesView } from "@/features/employees/employees-view";

async function EmployeesData() {
  const [employees, settings, canManage] = await Promise.all([
    getEmployees(),
    getSettings(),
    getCanManage(),
  ]);
  return <EmployeesView employees={employees} settings={settings} canManage={canManage} />;
}

export default function EmployeesPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">กำลังโหลด...</p>}
    >
      <EmployeesData />
    </Suspense>
  );
}
