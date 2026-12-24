import { Suspense } from "react";
import { getDeviceRequests, getProfile, getSettings } from "@/lib/server-api";
import { NoPermission } from "@/components/ui/no-permission";
import { RequestForm } from "@/features/requests/request-form";
import { MyRequests } from "@/features/requests/my-requests";
import { BorrowedDevices } from "@/features/requests/borrowed-devices";
import { AUTH_ENABLED } from "@/lib/auth-flag";
import { closedOptionValues } from "@/lib/constants";
import { AlertTriangleIcon } from "@/components/ui/icons";
import Link from "next/link";

async function RequestData({ searchParams }: { searchParams: PageProps<"/request">["searchParams"] }) {
  // ?type=RETURN&device=id มาจากหน้าสแกน QR: เลือกประเภทและเครื่องไว้ให้
  const { type, device } = await searchParams;
  // ผู้ขอคือคนที่ log in อยู่ ปิดระบบ log in อยู่จึงไม่รู้ว่าใครเป็นผู้ขอ
  if (!AUTH_ENABLED) {
    return (
      <NoPermission title="ยังส่งใบขอไม่ได้">
        ต้องเปิดระบบ log in ก่อน ระบบจึงจะรู้ว่าใครเป็นผู้ขอ
      </NoPermission>
    );
  }

  const [profile, settings, requests] = await Promise.all([
    getProfile(),
    getSettings(),
    getDeviceRequests(),
  ]);
  // หน้านี้แสดงเฉพาะใบของตัวเอง (IT ดูทุกใบได้ที่หน้าจัดการใบเบิก)
  const mine = requests.filter((r) => r.employee_id === profile.id);
  // สถานที่ทำงานปิดโครงการแล้ว: ต้องเปลี่ยนที่หน้าข้อมูลส่วนตัวก่อน (API ก็ปฏิเสธเหมือนกัน)
  const closedLocation =
    profile.location && closedOptionValues(settings, "LOCATION").includes(profile.location)
      ? profile.location
      : null;

  if (closedLocation) {
    return (
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 sm:flex-row sm:items-center">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <AlertTriangleIcon size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">
              สถานที่ทำงาน &quot;{closedLocation}&quot; ปิดโครงการแล้ว
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              กรุณาเปลี่ยนสถานที่ทำงานที่หน้าข้อมูลส่วนตัวก่อน จึงจะส่งใบขอ แจ้งซ่อม หรือขอขยายเวลาได้
            </p>
          </div>
          <Link
            href="/profile"
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-amber-500 px-4 text-xs font-semibold text-white hover:bg-amber-600"
          >
            ไปเปลี่ยนสถานที่ทำงาน
          </Link>
        </div>
        <MyRequests requests={mine} userId={profile.id} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* เครื่องที่ยืมอยู่: เตือนใกล้ครบ/เกินกำหนด และขอขยายเวลา */}
      <BorrowedDevices devices={profile.devices} />
      <RequestForm
        profile={profile}
        settings={settings}
        // ใบล่าสุดที่มีตำแหน่ง (เรียงใหม่สุดก่อนจาก API)
        defaultPosition={mine.find((r) => r.position)?.position}
        initialType={type === "RETURN" || type === "UPGRADE" || type === "REPAIR" ? type : undefined}
        initialDeviceId={typeof device === "string" ? device : undefined}
      />
      <MyRequests requests={mine} userId={profile.id} />
    </div>
  );
}

export default function RequestPage({ searchParams }: PageProps<"/request">) {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">กำลังโหลด...</p>}
    >
      <RequestData searchParams={searchParams} />
    </Suspense>
  );
}
