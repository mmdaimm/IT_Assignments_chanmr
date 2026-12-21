import { AuthShell } from "@/components/layout/auth-shell";
import { SetupForm } from "@/features/auth/setup-form";

export default function SetupPage() {
  return (
    <AuthShell
      title="ตั้งค่าระบบครั้งแรก"
      subtitle="สร้างพนักงาน IT คนแรกของระบบ เมื่อสร้างแล้วหน้านี้จะปิดเอง"
    >
      <SetupForm />
    </AuthShell>
  );
}
