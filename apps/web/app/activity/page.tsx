import { Suspense } from "react";
import { getActivityFirstPage, getCanManage } from "@/lib/server-api";
import { NoPermission } from "@/components/ui/no-permission";
import { ACTIVITY_PAGE_SIZE } from "@/lib/constants";
import { ActivityView } from "@/features/activity/activity-view";

async function ActivityData() {
  // เฉพาะแผนก IT (log มี IP/อุปกรณ์ของทุกคน API ก็ตอบ 403 ให้แผนกอื่น)
  if (!(await getCanManage())) {
    return <NoPermission title="ไม่มีสิทธิ์ดูบันทึกการใช้งาน" />;
  }
  const first = await getActivityFirstPage(ACTIVITY_PAGE_SIZE);
  return <ActivityView initial={first} />;
}

export default function ActivityPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">กำลังโหลด...</p>}
    >
      <ActivityData />
    </Suspense>
  );
}
