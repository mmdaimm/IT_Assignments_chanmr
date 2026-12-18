"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { XIcon } from "@/components/ui/icons";

/**
 * รูปย่อที่กดแล้วแสดงรูปขยายในหน้าต่างกลางจอ (ไม่เปิดแท็บใหม่)
 * ปิดได้ด้วยปุ่ม ×, กดพื้นหลัง หรือกด Esc
 * รูปมาจาก API (ผ่าน /api ต้องส่ง cookie log in) จึงใช้ <img> ธรรมดาแทน next/image
 */
export function ZoomableImage({
  src,
  alt,
  className = "",
  imgClassName = "",
}: {
  src: string;
  alt: string;
  /** class ของกรอบรูปย่อ */
  className?: string;
  /** class ของรูปย่อ */
  imgClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="กดเพื่อดูรูปขยาย"
        className={`block w-full cursor-zoom-in overflow-hidden transition-opacity hover:opacity-90 ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} loading="lazy" className={imgClassName} />
      </button>
      {open && (
        <ImageLightbox src={src} alt={alt} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

export function ImageLightbox({
  src,
  alt,
  onClose,
}: {
  src: string;
  alt: string;
  onClose: () => void;
}) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    // ใช้ช่วง capture และหยุด event: กด Esc ปิดแค่รูปขยาย ไม่ปิดหน้าต่างรายละเอียดที่อยู่ข้างหลังด้วย
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener("keydown", handleEsc, true);
    return () => window.removeEventListener("keydown", handleEsc, true);
  }, []);

  // portal ไปที่ body: หน้าต่างรายละเอียดมี animation (transform) ทำให้ fixed ข้างในไม่เต็มจอ
  return createPortal(
    <div
      className="animate-overlay-in fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={alt}
        className="animate-modal-in relative max-h-full max-w-5xl rounded-lg bg-white p-5 pt-10 shadow-2xl"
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
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          className="max-h-[calc(100vh-8rem)] max-w-full object-contain"
        />
        <p className="mt-2 text-center text-xs text-slate-500">{alt}</p>
      </div>
    </div>,
    document.body,
  );
}
