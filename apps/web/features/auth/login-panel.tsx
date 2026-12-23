"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { devLogin, getDevLoginAvailable, getSetupAvailable, lineLoginUrl } from "@/lib/api";
import { errorMessage } from "@/lib/utils";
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
  // ทางเข้าพิเศษตอน dev: แสดงเฉพาะตอนรัน next dev และ API เปิด DEV_LOGIN (build production ไม่มีปุ่ม)
  const [canDevLogin, setCanDevLogin] = useState(false);
  const [devBusy, setDevBusy] = useState(false);
  const [devError, setDevError] = useState<string | null>(null);

  useEffect(() => {
    getSetupAvailable().then(setCanSetup, () => setCanSetup(false));
    if (process.env.NODE_ENV === "development") {
      getDevLoginAvailable().then(setCanDevLogin, () => setCanDevLogin(false));
    }
  }, []);

  const handleDevLogin = async () => {
    setDevBusy(true);
    setDevError(null);
    try {
      await devLogin();
      // โหลดหน้าใหม่ทั้งหน้า ให้ proxy อ่าน cookie session ใหม่ (กลับไปหน้าที่ตั้งใจเปิดถ้ามี)
      const next = params.get("next");
      window.location.assign(next?.startsWith("/") && !next.startsWith("//") ? next : "/");
    } catch (err) {
      setDevError(errorMessage(err, "เข้าสู่ระบบแบบ dev ไม่สำเร็จ"));
      setDevBusy(false);
    }
  };

  return (
    <>
      {error && <AuthNotice>{error}</AuthNotice>}
      <LineLoginButton href={lineLoginUrl(params.get("next"))} label="เข้าสู่ระบบด้วย LINE" />
      <p className="mt-4 text-center text-[11px] leading-relaxed text-muted-foreground">
        ใช้งานครั้งแรก ระบบจะให้กรอกรหัสพนักงานและเบอร์โทร
        <br />
        เพื่อผูกบัญชี LINE กับข้อมูลพนักงาน
      </p>
      {process.env.NODE_ENV === "development" && canDevLogin && (
        <div className="mt-5 rounded-lg border border-dashed border-amber-500/60 bg-amber-500/5 p-3">
          {devError && <AuthNotice>{devError}</AuthNotice>}
          <button
            type="button"
            onClick={handleDevLogin}
            disabled={devBusy}
            className="flex h-10 w-full items-center justify-center rounded-lg bg-amber-500 text-sm font-semibold text-white transition-colors hover:bg-amber-600 disabled:opacity-60"
          >
            {devBusy ? "กำลังเข้าสู่ระบบ..." : "เข้าเป็น IT (เฉพาะ dev)"}
          </button>
          <p className="mt-2 text-center text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
            ข้าม LINE เข้าเป็นพนักงาน IT ทดสอบ (DEV-IT) · มีเฉพาะตอนพัฒนา ไม่มีบน production
          </p>
        </div>
      )}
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
