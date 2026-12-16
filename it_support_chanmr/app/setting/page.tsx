import { Suspense } from "react";
import { getSettings } from "@/lib/server-api";
import { SettingView } from "./setting-view";

async function SettingData() {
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
