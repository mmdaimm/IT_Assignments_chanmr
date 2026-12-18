import { Suspense } from "react";
import Link from "next/link";
import { DOC_STATUS_LABEL, docStatusOf } from "@/lib/constants";
import { getDeviceRequest } from "@/lib/server-api";
import { NoPermission } from "@/components/ui/no-permission";
import { formatDate } from "@/features/requests/format";
import { PrintButton } from "@/features/requests/documents/print-button";
import { RequestDocument } from "@/features/requests/documents/request-document";

async function DocumentData({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const num = Number(id);
  // ไม่พบ หรือเป็นใบของคนอื่น (API ตอบ 404 เหมือนกัน)
  const request = Number.isInteger(num) && num > 0 ? await getDeviceRequest(num) : null;
  if (!request) return <NoPermission title="ไม่พบใบขอเบิก">ไม่พบเอกสารนี้ หรือคุณไม่มีสิทธิ์เปิดดู</NoPermission>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/request" className="text-xs font-medium text-primary hover:underline">
          ← กลับไปหน้าขอเบิกอุปกรณ์
        </Link>
        <div className="flex gap-2">
          {request.status === "APPROVED" && (
            <Link
              href={`/request/${request.id}/receipt`}
              className="inline-flex h-10 items-center rounded-lg border border-emerald-500/40 bg-emerald-50 px-4 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300"
            >
              ใบรับ →
            </Link>
          )}
          {/* ใบที่ยกเลิกแล้วเปิดดูได้ แต่พิมพ์ไม่ได้ */}
          {request.status !== "CANCELLED" && <PrintButton label="พิมพ์ใบเบิก" />}
        </div>
      </div>
      {/* ใบที่ยังอัปโหลดเอกสารได้ (รออนุมัติ หรืออนุมัติแล้ว) */}
      {(request.status === "PENDING" || request.status === "APPROVED") && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-50 px-5 py-3 text-xs text-sky-800 print:hidden dark:bg-sky-500/10 dark:text-sky-300">
          <p className="text-sm font-semibold">
            สถานะเอกสาร: {DOC_STATUS_LABEL[docStatusOf(request)]}
            {request.status === "APPROVED" && " · ฝ่าย IT อนุมัติแล้ว"}
          </p>
          <p className="mt-0.5">
            {request.has_signed
              ? `แนบใบเบิกที่เซ็นแล้วเมื่อ ${formatDate(request.signed_uploaded_at)} ถ้าต้องการแก้ไฟล์ อัปโหลดใหม่ได้ที่หน้าขอเบิกอุปกรณ์`
              : "1. พิมพ์ใบเบิก  2. ลงลายมือชื่อ  3. อัปโหลดใบเบิกที่เซ็นแล้วที่ตาราง \"ใบขอเบิกของฉัน\" หน้าขอเบิกอุปกรณ์  4. รอฝ่าย IT อนุมัติ"}
          </p>
          {request.status === "APPROVED" && !request.has_receipt && (
            <p className="mt-0.5 font-semibold">
              ฝ่าย IT อนุมัติแล้ว: พิมพ์ใบรับ ลงลายมือชื่อ แล้วอัปโหลดใบรับที่ตาราง &quot;ใบขอเบิกของฉัน&quot;
            </p>
          )}
        </div>
      )}
      {request.status === "CANCELLED" && (
        <div className="rounded-xl border border-slate-300 bg-slate-100 px-5 py-3 text-xs text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
          <p className="text-sm font-semibold">สถานะเอกสาร: ยกเลิกการขอ</p>
          <p className="mt-0.5">
            ยกเลิกเมื่อ {formatDate(request.cancelled_at)} · เก็บไว้เป็นประวัติ พิมพ์ใช้งานไม่ได้
          </p>
        </div>
      )}
      <RequestDocument request={request} />
    </div>
  );
}

export default function RequestDocumentPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">กำลังโหลดเอกสาร...</p>}>
      <DocumentData params={params} />
    </Suspense>
  );
}
