import { Suspense } from "react";
import { getEmployees, getSettings } from "@/lib/api";
import { EmployeesView } from "./employees-view";

async function EmployeesData() {
  const [employees, settings] = await Promise.all([
    getEmployees(),
    getSettings(),
  ]);
  return <EmployeesView employees={employees} settings={settings} />;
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
