"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { DeviceRequest } from "@/lib/api";
import { canPrintRequest, docName } from "@/lib/constants";
import { ArrowUpRightIcon, PrinterIcon, XIcon } from "@/components/ui/icons";
import { PrintableRequest } from "@/features/requests/documents/printable-request";

/**
 * ดูใบในหน้าต่างกลางจอ (lightbox) ไม่ต้องออกจากหน้ารายการ และพิมพ์จากหน้าต่างนี้ได้เลย
 * ปิดได้ด้วยปุ่ม ×, กดพื้นหลัง หรือกด Esc
 * fillOnPrint = ฝ่าย IT พิมพ์ใบที่ออกแล้ว: ใส่วันที่ส่งมอบเป็นวันที่พิมพ์ (เหมือนหน้าเอกสาร)
 * ตอนพิมพ์ เอากรอบหน้าต่างออก ให้เหลือแต่ใบ A4 (globals.css พิมพ์เฉพาะ .print-area)
 */
export function RequestDocModal({
  request,
  onClose,
  fillOnPrint = false,
}: {
  request: DeviceRequest;
  onClose: () => void;
  fillOnPrint?: boolean;
}) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener("keydown", handleEsc, true);
    // ไม่ให้หน้าข้างหลังเลื่อนตามตอนเลื่อนดูเอกสาร
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleEsc, true);
      document.body.style.overflow = overflow;
    };
  }, []);

  const printable = canPrintRequest(request);

  return createPortal(
    <div
      className="animate-overlay-in fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-950/70 p-4 print:static print:block print:overflow-visible print:bg-transparent print:p-0 print:animate-none"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${docName(request)} ${request.request_no}`}
        className="animate-modal-in relative my-auto max-w-full rounded-lg bg-slate-200 p-3 pt-14 shadow-2xl print:static print:m-0 print:transform-none print:animate-none print:bg-transparent print:p-0 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute inset-x-3 top-2.5 flex items-center justify-between gap-3 print:hidden">
          <div className="min-w-0">
            <span className="block truncate font-mono text-sm font-semibold text-slate-800">
              {request.request_no}
            </span>
            <span className="block truncate text-2xs text-slate-600">
              {printable
                ? fillOnPrint
                  ? "พิมพ์แล้วระบบใส่วันที่ส่งมอบเป็นวันที่พิมพ์"
                  : `เลือก "บันทึกเป็น PDF" ได้ในหน้าต่างพิมพ์`
                : request.status === "CANCELLED"
                  ? "ใบนี้ยกเลิกแล้ว พิมพ์ใช้งานไม่ได้"
                  : "ยังพิมพ์ไม่ได้ รอฝ่าย IT ออกใบ"}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href={`/request/${request.id}`}
              title="เปิดเอกสารเต็มหน้า"
              aria-label="เปิดเอกสารเต็มหน้า"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-300 hover:text-slate-900"
            >
              <ArrowUpRightIcon size={16} />
            </Link>
            {printable && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
              >
                <PrinterIcon size={14} />
                พิมพ์{docName(request)}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิด"
              className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-slate-300 hover:text-slate-900"
            >
              <XIcon size={18} />
            </button>
          </div>
        </div>
        <PrintableRequest request={request} fillOnPrint={fillOnPrint && !!request.issued_at} />
      </div>
    </div>,
    document.body,
  );
}
