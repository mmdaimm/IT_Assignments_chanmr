import { Suspense } from "react";
import { getCanManage, getDeviceRequests } from "@/lib/server-api";
import { REVIEW_OPEN_TO_ALL } from "@/lib/constants";
import { NoPermission } from "../components/no-permission";
import { HandleRequestsView } from "./handle-requests-view";

async function HandleRequestsData() {
  // เฉพาะแผนก IT (API ก็ไม่ให้แผนกอื่นอนุมัติ/ยกเลิกแทนอยู่แล้ว)
  // ตอนนี้เปิดให้ทุกแผนกชั่วคราว (REVIEW_OPEN_TO_ALL)
  if (!REVIEW_OPEN_TO_ALL && !(await getCanManage())) {
    return <NoPermission title="ไม่มีสิทธิ์เข้าหน้าจัดการใบเบิกอุปกรณ์" />;
  }
  // แผนก IT (หรือทุกคนตอนเปิดชั่วคราว) ได้ใบขอเบิกของทุกคน
  const requests = await getDeviceRequests();
  return <HandleRequestsView requests={requests} />;
}

export default function HandleRequestsPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">กำลังโหลด...</p>}
    >
      <HandleRequestsData />
    </Suspense>
  );
}
