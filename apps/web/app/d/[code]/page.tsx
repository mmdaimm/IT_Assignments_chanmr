import { cookies } from "next/headers";
import type { Metadata } from "next";
import { Suspense } from "react";
import type { DeviceScan } from "@/lib/api";
import {
  ScanDevice,
  ScanNotFound,
  ScanPublic,
  ScanShell,
} from "@/features/devices/device-scan";

export const metadata: Metadata = { title: "อุปกรณ์ · Chan M&R Management" };

const API_URL = process.env.API_URL ?? "http://localhost:4000";

// รหัสทรัพย์สินที่เป็นไปได้ (ตรงกับ ASSET_CODE_PATTERN ใน apps/api/src/lib/asset-code.ts)
const CODE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/;

/**
 * หน้าที่เปิดจากการสแกน QR บนสติกเกอร์ เปิดได้โดยไม่ต้อง log in (proxy.ts)
 * ยังไม่ log in = เห็นแค่ว่าเป็นทรัพย์สินบริษัท ไม่มีข้อมูลเครื่อง
 */
async function ScanData({ params }: { params: Promise<{ code: string }> }) {
  const raw = (await params).code;
  let code = raw;
  try {
    code = decodeURIComponent(raw);
  } catch {
    // % ที่ถอดไม่ได้ = รหัสผิดรูปแบบ (ไปที่ "ไม่พบ" ด้านล่าง)
  }
  if (!CODE.test(code)) {
    return (
      <ScanShell>
        <ScanNotFound code={code.slice(0, 30)} />
      </ScanShell>
    );
  }

  const sid = (await cookies()).get("sid")?.value;
  let scan: DeviceScan | null = null;
  let status = 401;
  if (sid) {
    const res = await fetch(`${API_URL}/devices/by-code/${encodeURIComponent(code)}`, {
      cache: "no-store",
      headers: { cookie: `sid=${sid}` },
    });
    status = res.status;
    if (res.ok) scan = (await res.json()) as DeviceScan;
    else if (status !== 401 && status !== 404) {
      throw new Error(`เรียก API ไม่สำเร็จ (${status})`);
    }
  }

  return (
    <ScanShell>
      {scan ? (
        <ScanDevice scan={scan} />
      ) : status === 404 ? (
        <ScanNotFound code={code} />
      ) : (
        <ScanPublic code={code} />
      )}
    </ScanShell>
  );
}

// อ่าน cookie/เรียก API ตอนเปิดหน้า ต้องอยู่ใน Suspense (cacheComponents)
export default function ScanPage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense
      fallback={<p className="p-6 text-center text-sm text-muted-foreground">กำลังโหลด...</p>}
    >
      <ScanData params={params} />
    </Suspense>
  );
}
