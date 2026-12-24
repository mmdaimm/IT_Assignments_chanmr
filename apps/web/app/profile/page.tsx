import { Suspense } from "react";
import { getDeviceRequests, getProfile, getSettings } from "@/lib/server-api";
import { ProfileView } from "@/features/profile/profile-view";

async function ProfileContent() {
  const [profile, settings, requests] = await Promise.all([
    getProfile(),
    getSettings(),
    getDeviceRequests(),
  ]);
  // ใบขอของตัวเองเท่านั้น (IT ได้ทุกใบจาก API จึงกรองที่นี่)
  const mine = requests.filter((r) => r.employee_id === profile.id);
  return <ProfileView profile={profile} settings={settings} requests={mine} />;
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">กำลังโหลด...</p>}
    >
      <ProfileContent />
    </Suspense>
  );
}
