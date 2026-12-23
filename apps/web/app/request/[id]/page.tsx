import { Suspense } from "react";
import Link from "next/link";
import {
  DOC_STATUS_LABEL,
  canPrintRequest,
  docName,
  docStatusOf,
  hasReceipt,
} from "@/lib/constants";
import { getCanManage, getDeviceRequest } from "@/lib/server-api";
import { NoPermission } from "@/components/ui/no-permission";
import { formatDate } from "@/features/requests/format";
import { PrintButton } from "@/features/requests/documents/print-button";
import { PrintableRequest } from "@/features/requests/documents/printable-request";

async function DocumentData({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const num = Number(id);
  // ไม่พบ หรือเป็นใบของคนอื่น (API ตอบ 404 เหมือนกัน)
  const [request, canManage] = await Promise.all([
    Number.isInteger(num) && num > 0 ? getDeviceRequest(num) : null,
    getCanManage(),
  ]);
  if (!request)
    return (
      <NoPermission title="ไม่พบใบขอ">
        ไม่พบเอกสารนี้ หรือคุณไม่มีสิทธิ์เปิดดู
      </NoPermission>
    );

  const doc = docStatusOf(request);
  const printable = canPrintRequest(request);
  // ฝ่าย IT พิมพ์ใบที่ออกแล้ว = ใส่วันที่ส่งมอบเป็นวันที่พิมพ์
  const itPrint = canManage && !!request.issued_at;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={canManage ? "/handle-request" : "/request"}
          className="text-xs font-medium text-primary hover:underline"
        >
          ← กลับไปหน้า{canManage ? "จัดการใบขออุปกรณ์" : "ขอเบิกอุปกรณ์"}
        </Link>
        <div className="flex gap-2">
          {/* ใบเก่าที่อนุมัติก่อนมีขั้นตอนออกใบ ใช้ใบรับแยก */}
          {hasReceipt(request) && (
            <Link
              href={`/request/${request.id}/receipt`}
              className="inline-flex h-10 items-center rounded-lg border border-emerald-500/40 bg-emerald-50 px-4 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300"
            >
              ใบรับ →
            </Link>
          )}
          {printable && (
            <PrintButton
              label={`พิมพ์${docName(request)}${itPrint ? " (ใส่วันที่ส่งมอบ)" : ""}`}
            />
          )}
        </div>
      </div>

      {doc === "WAIT_ISSUE" && (
        <div className="rounded-xl border border-orange-500/30 bg-orange-50 px-5 py-3 text-xs text-orange-800 print:hidden dark:bg-orange-500/10 dark:text-orange-300">
          <p className="text-sm font-semibold">
            สถานะเอกสาร: {DOC_STATUS_LABEL[doc]}
          </p>
          <p className="mt-0.5">
            {canManage
              ? `${request.request_type === "WITHDRAW" || request.request_type === "BORROW" ? "หาอุปกรณ์แล้ว" : ""}กด "ออก${docName(request)}" ที่หน้าจัดการใบขออุปกรณ์ ผู้ขอจึงพิมพ์ใบไปเซ็นได้`
              : "ฝ่าย IT กำลังตรวจสอบและออกใบ ยังพิมพ์ไม่ได้ เมื่อออกใบแล้วจะพิมพ์ไปเซ็นได้ที่หน้านี้"}
          </p>
        </div>
      )}
      {(doc === "WAIT_REQUEST" ||
        doc === "WAIT_APPROVAL" ||
        doc === "WAIT_RECEIPT") && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-50 px-5 py-3 text-xs text-sky-800 print:hidden dark:bg-sky-500/10 dark:text-sky-300">
          <p className="text-sm font-semibold">
            สถานะเอกสาร: {DOC_STATUS_LABEL[doc]}
            {request.issued_at &&
              ` · ออกใบเมื่อ ${formatDate(request.issued_at)}`}
          </p>
          <p className="mt-0.5">
            {doc === "WAIT_RECEIPT"
              ? 'พิมพ์ใบรับ ลงลายมือชื่อ แล้วอัปโหลดใบรับที่ตาราง "ใบขอของฉัน"'
              : request.has_signed
                ? canManage
                  ? `ผู้ขอแนบใบที่เซ็นแล้วเมื่อ ${formatDate(request.signed_uploaded_at)} · พิมพ์ใบนี้ (ระบบใส่วันที่ส่งมอบเป็นวันที่พิมพ์) เซ็นส่งมอบ แล้วกดอนุมัติที่หน้าจัดการใบขออุปกรณ์`
                  : `แนบใบที่เซ็นแล้วเมื่อ ${formatDate(request.signed_uploaded_at)} รอฝ่าย IT อนุมัติ ถ้าต้องการแก้ไฟล์ อัปโหลดใหม่ได้ที่หน้าขอเบิกอุปกรณ์`
                : canManage
                  ? `รอผู้ขอพิมพ์${docName(request)}ไปเซ็นแล้วอัปโหลดกลับ`
                  : `1. พิมพ์${docName(request)}  2. ลงลายมือชื่อ  3. อัปโหลดใบที่เซ็นแล้วที่ตาราง "ใบขอของฉัน" หน้าขอเบิกอุปกรณ์  4. รอฝ่าย IT อนุมัติ`}
          </p>
        </div>
      )}
      {request.status === "CANCELLED" && (
        <div className="rounded-xl border border-slate-300 bg-slate-100 px-5 py-3 text-xs text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
          <p className="text-sm font-semibold">สถานะเอกสาร: ยกเลิกการขอ</p>
          <p className="mt-0.5">
            ยกเลิกเมื่อ {formatDate(request.cancelled_at)} · เก็บไว้เป็นประวัติ
            พิมพ์ใช้งานไม่ได้
          </p>
        </div>
      )}
      <PrintableRequest
        request={request}
        fillOnPrint={itPrint}
        // ผู้ขอพิมพ์ใบคืนที่ IT ออกแล้ว: ใส่วันที่ช่องผู้รับมอบ
        fillReceiverOnPrint={!canManage && request.request_type === "RETURN" && !!request.issued_at}
      />
    </div>
  );
}

export default function RequestDocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-muted-foreground">กำลังโหลดเอกสาร...</p>
      }
    >
      <DocumentData params={params} />
    </Suspense>
  );
}
