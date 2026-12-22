import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { QrLabels } from "@/features/devices/qr-labels";
import { publicUrl } from "@/lib/public-url";

export const metadata: Metadata = { title: "พิมพ์สติกเกอร์ QR · Chan M&R Management" };

async function Labels() {
  // อ่าน PUBLIC_URL ตอนเปิดหน้า (ไม่ใช่ตอน build) เปลี่ยนโดเมนแล้วแค่ restart
  await connection();
  return <QrLabels siteUrl={publicUrl()} />;
}

// หน้าพิมพ์ไม่มีเมนู (dashboard-shell.tsx) เลือกเครื่องที่จะพิมพ์จากหน้ารายชื่ออุปกรณ์
export default function LabelsPage() {
  return (
    <Suspense fallback={<p className="p-4 text-sm text-muted-foreground">กำลังโหลด...</p>}>
      <Labels />
    </Suspense>
  );
}
