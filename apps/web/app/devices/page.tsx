import { Suspense } from "react";
import { getCanManage, getDevices, getSettings } from "@/lib/server-api";
import { DevicesView } from "@/features/devices/devices-view";
import { publicUrl } from "@/lib/public-url";

// 1. แยกส่วนดึงข้อมูลออกมาเป็น Component ย่อย
async function DevicesContent() {
  const [devices, settings, canManage] = await Promise.all([
    getDevices(),
    getSettings(),
    getCanManage(),
  ]);
  return (
    <DevicesView
      devices={devices}
      settings={settings}
      canManage={canManage}
      siteUrl={publicUrl()}
    />
  );
}

// 2. หน้าหลักห่อด้วย <Suspense>
export default function DevicesPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">กำลังโหลด...</p>}
    >
      <DevicesContent />
    </Suspense>
  );
}
