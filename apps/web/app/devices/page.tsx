import { Suspense } from "react";
import { getCanManage, getDevices, getSettings } from "@/lib/server-api";
import { DevicesView } from "@/features/devices/devices-view";

// 1. แยกส่วนดึงข้อมูลออกมาเป็น Component ย่อย
async function DevicesContent({ searchParams }: { searchParams: PageProps<"/devices">["searchParams"] }) {
  // ?view=id / ?edit=id มาจากหน้าสแกน QR: เปิดรายละเอียด/ฟอร์มแก้ไขของเครื่องนั้นเลย
  const { view, edit } = await searchParams;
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
      openId={Number(edit ?? view) || null}
      openMode={edit ? "edit" : "view"}
    />
  );
}

// 2. หน้าหลักห่อด้วย <Suspense>
export default function DevicesPage({ searchParams }: PageProps<"/devices">) {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">กำลังโหลด...</p>}
    >
      <DevicesContent searchParams={searchParams} />
    </Suspense>
  );
}
