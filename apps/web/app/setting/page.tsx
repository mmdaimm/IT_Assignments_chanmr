import { Suspense } from "react";
import { getCanManage, getSettings } from "@/lib/server-api";
import { NoPermission } from "@/components/ui/no-permission";
import { SettingView } from "@/features/settings/setting-view";

async function SettingData() {
  // หน้าตั้งค่าเข้าได้เฉพาะแผนก IT (API ก็ไม่ให้แผนกอื่นแก้ตัวเลือกอยู่แล้ว)
  if (!(await getCanManage())) return <NoPermission title="ไม่มีสิทธิ์เข้าหน้าตั้งค่า" />;

  const settings = await getSettings();
  return <SettingView settings={settings} />;
}

export default function SettingPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">กำลังโหลด...</p>}
    >
      <SettingData />
    </Suspense>
  );
}
