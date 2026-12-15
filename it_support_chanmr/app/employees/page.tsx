import { Suspense } from "react";
import { getEmployees } from "@/lib/api";
import { EmployeesView } from "./employees-view";

async function EmployeesData() {
  const employees = await getEmployees();
  return <EmployeesView employees={employees} />;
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
