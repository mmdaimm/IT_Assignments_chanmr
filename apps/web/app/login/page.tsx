import { Suspense } from "react";
import { AuthShell } from "@/components/layout/auth-shell";
import { LoginPanel } from "@/features/auth/login-panel";

export default function LoginPage() {
  return (
    <AuthShell
      title="เข้าสู่ระบบ"
      subtitle="ใช้บัญชี LINE ของคุณ บนคอมพิวเตอร์สแกน QR code ด้วยแอป LINE บนมือถือกดยืนยันในแอปได้เลย"
    >
      {/* useSearchParams ต้องอยู่ใน Suspense */}
      <Suspense fallback={null}>
        <LoginPanel />
      </Suspense>
    </AuthShell>
  );
}
