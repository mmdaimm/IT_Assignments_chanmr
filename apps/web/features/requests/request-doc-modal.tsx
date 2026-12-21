"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { DeviceRequest } from "@/lib/api";
import { canPrintRequest, docName } from "@/lib/constants";
import { PrinterIcon, XIcon } from "@/components/ui/icons";
import { RequestDocument } from "@/features/requests/documents/request-document";

/**
 * ดูใบเบิกในหน้าต่างกลางจอ (แบบเดียวกับรูปขยาย) ไม่ต้องออกจากหน้ารายการ
 * ปิดได้ด้วยปุ่ม ×, กดพื้นหลัง หรือกด Esc · พิมพ์ต้องไปที่หน้าเอกสาร
 */
export function RequestDocModal({
  request,
  onClose,
}: {
  request: DeviceRequest;
  onClose: () => void;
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

  return createPortal(
    <div
      className="animate-overlay-in fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-950/70 p-4 print:hidden"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${docName(request)} ${request.request_no}`}
        className="animate-modal-in relative my-auto max-w-full rounded-lg bg-slate-200 p-3 pt-12 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute inset-x-3 top-2 flex items-center justify-between gap-3">
          <span className="truncate text-sm font-semibold text-slate-800">{request.request_no}</span>
          <div className="flex items-center gap-1.5">
            {canPrintRequest(request) && (
              <Link
                href={`/request/${request.id}`}
                className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <PrinterIcon size={14} />
                ไปหน้าพิมพ์
              </Link>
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
        <RequestDocument request={request} />
      </div>
    </div>,
    document.body,
  );
}
