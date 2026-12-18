"use client";

import { useSearchParams } from "next/navigation";
import { LINE_LOGIN_URL } from "@/lib/api";
import { AuthNotice, LineLoginButton } from "@/components/layout/auth-shell";

// รหัส error ที่ API ส่งกลับมาใน /login?error=...
const ERRORS: Record<string, string> = {
  not_configured: "ระบบยังไม่ได้ตั้งค่า LINE Login กรุณาติดต่อ IT",
  cancelled: "ยกเลิกการเข้าสู่ระบบแล้ว",
  invalid_state: "การเข้าสู่ระบบหมดเวลาหรือไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
  line_failed: "เชื่อมต่อ LINE ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
  inactive: "บัญชีพนักงานนี้ไม่ได้อยู่ในสถานะทำงานอยู่ กรุณาติดต่อ IT",
};

export function LoginPanel() {
  const code = useSearchParams().get("error");
  const error = code ? (ERRORS[code] ?? "เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง") : null;

  return (
    <>
      {error && <AuthNotice>{error}</AuthNotice>}
      <LineLoginButton href={LINE_LOGIN_URL} label="เข้าสู่ระบบด้วย LINE" />
      <p className="mt-4 text-center text-[11px] leading-relaxed text-muted-foreground">
        ใช้งานครั้งแรก ระบบจะให้กรอกรหัสพนักงานและเบอร์โทร
        <br />
        เพื่อผูกบัญชี LINE กับข้อมูลพนักงาน
      </p>
    </>
  );
}
