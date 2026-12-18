import { AuthShell } from "@/components/layout/auth-shell";
import { RegisterForm } from "@/features/auth/register-form";

export default function RegisterPage() {
  return (
    <AuthShell
      title="ผูกบัญชี LINE กับพนักงาน"
      subtitle="ใช้งานครั้งแรก กรอกรหัสพนักงานและเบอร์โทรที่บันทึกไว้ในระบบ เพื่อยืนยันว่าเป็นคุณ"
    >
      <RegisterForm />
    </AuthShell>
  );
}
