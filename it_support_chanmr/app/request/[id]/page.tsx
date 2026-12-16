import { Suspense } from "react";
import Link from "next/link";
import { getDeviceRequest } from "@/lib/server-api";
import { NoPermission } from "../../components/no-permission";
import { formatDate } from "../format";
import { PrintButton } from "./print-button";
import { RequestDocument } from "./request-document";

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
        {/* ใบที่ยกเลิกแล้วเปิดดูได้ แต่พิมพ์ไม่ได้ */}
        {request.status !== "CANCELLED" && <PrintButton />}
      </div>
      {/* ใบที่ยังอัปโหลดเอกสารได้ (รออนุมัติ หรืออนุมัติแล้ว) */}
      {(request.status === "PENDING" || request.status === "APPROVED") && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-50 px-5 py-3 text-xs text-sky-800 print:hidden dark:bg-sky-500/10 dark:text-sky-300">
          <p className="text-sm font-semibold">
            สถานะเอกสาร: {request.has_signed ? "เอกสารครบถ้วน" : "รอเอกสาร"}
            {request.status === "APPROVED" && " · ฝ่าย IT อนุมัติแล้ว"}
          </p>
          <p className="mt-0.5">
            {request.has_signed
              ? `แนบใบที่เซ็นแล้วเมื่อ ${formatDate(request.signed_uploaded_at)} ถ้าต้องการแก้ไฟล์ อัปโหลดใหม่ได้ที่หน้าขอเบิกอุปกรณ์`
              : "1. พิมพ์เอกสาร  2. ลงลายมือชื่อ  3. อัปโหลดใบที่เซ็นแล้วที่ตาราง \"ใบขอเบิกของฉัน\" หน้าขอเบิกอุปกรณ์"}
          </p>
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
