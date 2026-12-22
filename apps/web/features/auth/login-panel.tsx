"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { getSetupAvailable, lineLoginUrl } from "@/lib/api";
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
  const params = useSearchParams();
  const code = params.get("error");
  const error = code ? (ERRORS[code] ?? "เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง") : null;
  // DB ใหม่ที่ยังไม่มีพนักงาน IT: แสดงทางเข้าไปตั้งค่าครั้งแรก
  const [canSetup, setCanSetup] = useState(false);

  useEffect(() => {
    getSetupAvailable().then(setCanSetup, () => setCanSetup(false));
  }, []);

  return (
    <>
      {error && <AuthNotice>{error}</AuthNotice>}
      <LineLoginButton href={lineLoginUrl(params.get("next"))} label="เข้าสู่ระบบด้วย LINE" />
      <p className="mt-4 text-center text-[11px] leading-relaxed text-muted-foreground">
        ใช้งานครั้งแรก ระบบจะให้กรอกรหัสพนักงานและเบอร์โทร
        <br />
        เพื่อผูกบัญชี LINE กับข้อมูลพนักงาน
      </p>
      {canSetup && (
        <div className="mt-5 border-t border-border pt-5">
          <Link
            href="/setup"
            className="flex h-10 w-full items-center justify-center rounded-lg border border-border text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            ตั้งค่าระบบครั้งแรก
          </Link>
          <p className="mt-2 text-center text-[11px] leading-relaxed text-muted-foreground">
            ยังไม่มีพนักงาน IT ในระบบ ใช้รหัสติดตั้งเพื่อสร้างคนแรก
          </p>
        </div>
      )}
    </>
  );
}
