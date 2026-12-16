import { Suspense } from "react";
import { getDevices, getSettings } from "@/lib/server-api";
import { DevicesView } from "./devices-view";

// 1. แยกส่วนดึงข้อมูลออกมาเป็น Component ย่อย
async function DevicesContent() {
  const [devices, settings] = await Promise.all([getDevices(), getSettings()]);
  return <DevicesView devices={devices} settings={settings} />;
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
