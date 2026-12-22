"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { XIcon } from "@/components/ui/icons";
import type { Device } from "@/lib/api";
import { isLocalOrigin, qrPath, scanUrl } from "@/lib/qr";

/**
 * QR ของเครื่องเดียว แสดงขยายกลางจอแบบ lightbox (เหมือนกดดูรูปอุปกรณ์)
 * ปิดได้ด้วยปุ่ม ×, กดพื้นหลัง หรือกด Esc · ปุ่มพิมพ์ = เปิดหน้าพิมพ์สติกเกอร์ของเครื่องนี้ดวงเดียว
 */
export function QrLightbox({
  device,
  siteUrl,
  onPrint,
  onClose,
}: {
  device: Device;
  /** ที่อยู่เว็บจริงจาก PUBLIC_URL (null = ใช้ที่อยู่ที่เปิดอยู่) */
  siteUrl: string | null;
  onPrint: () => void;
  onClose: () => void;
}) {
  const [origin] = useState(() => siteUrl ?? window.location.origin);
  const code = device.asset_code ?? "";
  const url = scanUrl(origin, code);
  const { d, size } = qrPath(url);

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
    return () => window.removeEventListener("keydown", handleEsc, true);
  }, []);

  return createPortal(
    <div
      className="animate-overlay-in fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`QR ${code}`}
        className="animate-modal-in relative w-full max-w-xs rounded-lg bg-white p-5 pt-10 text-center text-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิด"
          className="absolute top-2 right-2 rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <XIcon size={18} />
        </button>
        <svg
          viewBox={`-2 -2 ${size + 4} ${size + 4}`}
          className="mx-auto aspect-square w-full max-w-64"
          shapeRendering="crispEdges"
          role="img"
          aria-label={`QR ${code}`}
        >
          <rect x={-2} y={-2} width={size + 4} height={size + 4} fill="#fff" />
          <path d={d} fill="#000" />
        </svg>
        <p className="mt-3 font-mono text-lg font-bold">{code}</p>
        <p className="mt-0.5 text-sm text-slate-600">{device.device_name}</p>
        <p className="mt-2 break-all font-mono text-[11px] text-slate-400">{url}</p>
        {isLocalOrigin(origin) && (
          <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-left text-[11px] leading-relaxed text-amber-800">
            ลิงก์เป็นที่อยู่ในเครื่อง/วงแลน มือถือทั่วไปเปิดไม่ได้ ใช้ทดลองได้
            สติกเกอร์ที่ติดจริงต้องรอตั้งโดเมนของเว็บก่อน
          </p>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50"
          >
            ปิด
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="h-10 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            พิมพ์สติกเกอร์
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
