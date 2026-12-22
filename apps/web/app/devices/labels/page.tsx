import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { QrLabels } from "@/features/devices/qr-labels";

export const metadata: Metadata = { title: "พิมพ์สติกเกอร์ QR · Chan M&R Management" };

/** ที่อยู่เว็บจริง (เช่น https://it.chanmr.com) ที่ใส่ใน QR ไม่ตั้ง = ใช้ที่อยู่ที่เปิดหน้านี้อยู่ */
function publicUrl() {
  const raw = process.env.PUBLIC_URL?.split(",")[0]?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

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
