import { Suspense } from "react";
import Link from "next/link";
import { getDeviceRequest } from "@/lib/server-api";
import { NoPermission } from "@/components/ui/no-permission";
import { formatDate } from "@/features/requests/format";
import { PrintButton } from "@/features/requests/documents/print-button";
import { ReceiptDocument } from "@/features/requests/documents/receipt-document";

async function ReceiptData({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const num = Number(id);
  // ไม่พบ หรือเป็นใบของคนอื่น (API ตอบ 404 เหมือนกัน)
  const request = Number.isInteger(num) && num > 0 ? await getDeviceRequest(num) : null;
  if (!request) {
    return <NoPermission title="ไม่พบใบขอเบิก">ไม่พบเอกสารนี้ หรือคุณไม่มีสิทธิ์เปิดดู</NoPermission>;
  }

  const back = (
    <Link href="/request" className="text-xs font-medium text-primary hover:underline">
      ← กลับไปหน้าขอเบิกอุปกรณ์
    </Link>
  );

  // ใบเบิกแบบใหม่ (IT ออกใบแล้ว) รวมส่วนรับมอบไว้ในใบเบิก ไม่มีใบรับแยก
  if (request.issued_at) {
    return (
      <div className="space-y-4">
        {back}
        <NoPermission title="ไม่มีใบรับแยก">
          ใบนี้ใช้ใบเบิกแบบใหม่ที่รวมส่วนรับมอบอุปกรณ์ไว้แล้ว ดูและพิมพ์ได้ที่หน้าใบเบิก
        </NoPermission>
      </div>
    );
  }

  // ใบรับมีได้เฉพาะใบที่ IT อนุมัติแล้ว
  if (request.status !== "APPROVED") {
    return (
      <div className="space-y-4">
        {back}
        <NoPermission title="ยังพิมพ์ใบรับไม่ได้">
          ใบรับพิมพ์ได้หลังฝ่าย IT อนุมัติใบเบิกแล้วเท่านั้น
        </NoPermission>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        {back}
        <PrintButton label="พิมพ์ใบรับ" />
      </div>
      <div className="rounded-xl border border-emerald-500/30 bg-emerald-50 px-5 py-3 text-xs text-emerald-800 print:hidden dark:bg-emerald-500/10 dark:text-emerald-300">
        <p className="text-sm font-semibold">
          ใบรับ{request.has_receipt ? ` · แนบใบรับที่เซ็นแล้วเมื่อ ${formatDate(request.receipt_uploaded_at)}` : ""}
        </p>
        <p className="mt-0.5">
          {request.has_receipt
            ? "ถ้าต้องการแก้ไฟล์ อัปโหลดใหม่ได้ที่ตาราง \"ใบขอเบิกของฉัน\" หน้าขอเบิกอุปกรณ์"
            : "1. พิมพ์ใบรับ  2. ลงลายมือชื่อเมื่อได้รับอุปกรณ์  3. อัปโหลดใบรับที่เซ็นแล้วที่ตาราง \"ใบขอเบิกของฉัน\" หน้าขอเบิกอุปกรณ์"}
        </p>
      </div>
      <ReceiptDocument request={request} />
    </div>
  );
}

export default function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">กำลังโหลดเอกสาร...</p>}>
      <ReceiptData params={params} />
    </Suspense>
  );
}
