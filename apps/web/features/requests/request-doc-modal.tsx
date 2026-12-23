"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { signedDocumentUrl, type DeviceRequest } from "@/lib/api";
import { canPrintRequest, docName } from "@/lib/constants";
import { ArrowUpRightIcon, DownloadIcon, PrinterIcon, XIcon } from "@/components/ui/icons";
import { PrintableRequest } from "@/features/requests/documents/printable-request";
import { formatDate } from "@/features/requests/format";

/**
 * ดูใบในหน้าต่างกลางจอ (lightbox) ไม่ต้องออกจากหน้ารายการ และพิมพ์จากหน้าต่างนี้ได้เลย
 * ปิดได้ด้วยปุ่ม ×, กดพื้นหลัง หรือกด Esc
 * fillOnPrint = ฝ่าย IT พิมพ์ใบที่ออกแล้ว: ใส่วันที่ส่งมอบเป็นวันที่พิมพ์ (เหมือนหน้าเอกสาร)
 * ตอนพิมพ์ เอากรอบหน้าต่างออก ให้เหลือแต่ใบ A4 (globals.css พิมพ์เฉพาะ .print-area)
 * ใบที่ผู้ขออัปโหลดไฟล์ที่เซ็นแล้ว: เปิดมาที่ใบที่เซ็นแล้วก่อน สลับดู "ใบจากระบบ | ใบที่เซ็นแล้ว" ได้ในหน้าต่างเดียว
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

  // มีใบที่เซ็นแล้ว = แสดงใบที่เซ็นก่อน (สิ่งที่ IT ต้องตรวจ)
  const [view, setView] = useState<"doc" | "signed">(request.has_signed ? "signed" : "doc");
  const showSigned = view === "signed" && request.has_signed;
  const printable = canPrintRequest(request) && !showSigned;
  const signed = useSignedFile(request.has_signed ? request.id : null);
  const signedName = `${docName(request)}ที่เซ็นแล้ว`;

  return createPortal(
    <div
      className="print-portal animate-overlay-in fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-950/70 p-4 print:static print:block print:overflow-visible print:bg-transparent print:p-0 print:animate-none"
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
              {showSigned
                ? `ไฟล์ที่ผู้ขออัปโหลด${request.signed_uploaded_at ? ` เมื่อ ${formatDate(request.signed_uploaded_at)}` : ""}`
                : printable
                ? fillOnPrint
                  ? "พิมพ์แล้วระบบใส่วันที่ส่งมอบเป็นวันที่พิมพ์"
                  : `เลือก "บันทึกเป็น PDF" ได้ในหน้าต่างพิมพ์`
                : request.status === "CANCELLED"
                  ? "ใบนี้ยกเลิกแล้ว พิมพ์ใช้งานไม่ได้"
                  : "ยังพิมพ์ไม่ได้ รอฝ่าย IT ออกใบ"}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {request.has_signed && (
              <div
                role="group"
                aria-label="เอกสารที่แสดง"
                className="mr-1 inline-flex rounded-md bg-slate-300/70 p-0.5"
              >
                {(
                  [
                    ["doc", "ใบจากระบบ"],
                    ["signed", "ใบที่เซ็นแล้ว"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={view === key}
                    onClick={() => setView(key)}
                    className={`h-7 whitespace-nowrap rounded px-3 text-xs font-medium transition-colors ${
                      view === key
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <Link
              href={`/request/${request.id}`}
              title="เปิดเอกสารเต็มหน้า"
              aria-label="เปิดเอกสารเต็มหน้า"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-300 hover:text-slate-900"
            >
              <ArrowUpRightIcon size={16} />
            </Link>
            {showSigned && signed.file && (
              <a
                href={signed.file.url}
                download={`${request.request_no}-signed${signed.file.ext}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
              >
                <DownloadIcon size={14} />
                ดาวน์โหลดไฟล์
              </a>
            )}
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
        {showSigned ? (
          <SignedFileView state={signed} name={signedName} />
        ) : (
        <PrintableRequest
          request={request}
          fillOnPrint={fillOnPrint && !!request.issued_at}
          // ผู้ขอพิมพ์ใบคืนที่ IT ออกแล้ว (หน้าใบขอของฉัน): ใส่วันที่ช่องผู้รับมอบ
          fillReceiverOnPrint={!fillOnPrint && request.request_type === "RETURN" && !!request.issued_at}
        />
        )}
      </div>
    </div>,
    document.body,
  );
}

type SignedFile = { url: string; pdf: boolean; ext: string };

/**
 * โหลดไฟล์ที่ผู้ขอเซ็นแล้วผ่าน fetch (ส่ง cookie) เป็น blob URL ใช้ทั้งแสดงและดาวน์โหลด
 * API ไม่ยอมให้ฝังหน้าเว็บตัวเองใน iframe จึงเปิด URL ของ API ตรง ๆ ไม่ได้ · id = null ไม่โหลด
 */
function useSignedFile(id: number | null) {
  const [file, setFile] = useState<SignedFile | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (id === null) return;
    let url: string | null = null;
    let cancelled = false;
    fetch(signedDocumentUrl(id, "signed"), { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        const ext = blob.type === "application/pdf" ? ".pdf" : blob.type === "image/png" ? ".png" : ".jpg";
        setFile({ url, pdf: blob.type === "application/pdf", ext });
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return { file, error };
}

/** ไฟล์ที่เซ็นแล้วขนาดเท่ากระดาษ A4 (PDF ซ่อนแถบเครื่องมือของเบราว์เซอร์ ให้ดูเหมือนใบจากระบบ) */
function SignedFileView({
  state: { file, error },
  name,
}: {
  state: { file: SignedFile | null; error: boolean };
  name: string;
}) {
  const box = "flex h-[297mm] w-[210mm] max-w-full items-center justify-center bg-white";
  if (error) return <div className={`${box} text-sm text-rose-600`}>เปิด{name}ไม่สำเร็จ</div>;
  if (!file) return <div className={`${box} text-sm text-slate-500`}>กำลังโหลด{name}...</div>;
  return file.pdf ? (
    // #toolbar=0: ซ่อนแถบเครื่องมือ PDF ของ Edge/Chrome (Firefox ไม่รองรับ ยังเห็นแถบ)
    <iframe
      src={`${file.url}#toolbar=0&navpanes=0&view=FitH`}
      title={name}
      className="block h-[297mm] w-[210mm] max-w-full border-0 bg-white"
    />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element -- ไฟล์จาก blob ใช้ next/image ไม่ได้
    <img src={file.url} alt={name} className="block w-[210mm] max-w-full bg-white" />
  );
}
