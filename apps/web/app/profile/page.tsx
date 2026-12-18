import { Suspense } from "react";
import { getProfile, getSettings } from "@/lib/server-api";
import { ProfileView } from "@/features/profile/profile-view";

async function ProfileContent() {
  const [profile, settings] = await Promise.all([getProfile(), getSettings()]);
  return <ProfileView profile={profile} settings={settings} />;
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
