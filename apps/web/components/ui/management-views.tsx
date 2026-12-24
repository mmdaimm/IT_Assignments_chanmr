"use client";
import React, { useEffect, useRef, useState } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  PencilIcon,
  PlusIcon,
  QrCodeIcon,
  SearchIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from "@/components/ui/icons";
import { PICTURE_ACCEPT, PICTURE_MAX_BYTES } from "@/lib/api";

type SelectOption = { value: string; label: string };

// เครื่องมือค้นหา
export function FilterToolbarCard({
  query,
  onQueryChange,
  queryPlaceholder,
  filter1,
  onFilter1Change,
  filter1DefaultLabel,
  filter1Options,
  filter2,
  onFilter2Change,
  filter2DefaultLabel,
  filter2Options,
  onSearchSubmit,
  onOpenAdd,
  onImport,
  onExport,
  extraActions,
}: {
  query: string;
  onQueryChange: (val: string) => void;
  queryPlaceholder: string;
  filter1: string;
  onFilter1Change: (val: string) => void;
  filter1DefaultLabel: string;
  filter1Options: SelectOption[];
  filter2: string;
  onFilter2Change: (val: string) => void;
  /** ตัวกรองที่ 2 (ไม่บังคับ ไม่ส่ง filter2Options = ไม่แสดง) */
  filter2DefaultLabel?: string;
  filter2Options?: SelectOption[];
  onSearchSubmit: (e: React.FormEvent) => void;
  onOpenAdd?: () => void;
  /** เปิดหน้าต่างนำเข้าจาก Excel (ไม่ส่ง = ไม่มีปุ่ม) */
  onImport?: () => void;
  /** ส่งออกรายการที่กรองอยู่เป็น Excel (ไม่ส่ง = ไม่มีปุ่ม) */
  onExport?: () => void;
  /** ปุ่มเพิ่มเติมของหน้านั้น ๆ วางก่อนปุ่มเพิ่ม/นำเข้า/ส่งออก */
  extraActions?: React.ReactNode;
}) {
  // ปุ่มจัดการ (เพิ่ม/นำเข้า/ส่งออก) อยู่บนหัวการ์ด แถวค้นหาเหลือแค่ช่องค้นหา ตัวกรอง และปุ่มค้นหา
  const hasActions = Boolean(onOpenAdd || onImport || onExport || extraActions);
  const fieldClass =
    "h-10 w-full rounded-lg border border-border bg-background text-[13px] text-foreground outline-none transition-colors focus:border-primary";
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-card">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-foreground">เครื่องมือค้นหา</h2>
        {hasActions && (
          <div className="flex flex-wrap items-center gap-2">
            {extraActions}
            {onOpenAdd && (
              <button
                type="button"
                onClick={onOpenAdd}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-emerald-700"
              >
                <PlusIcon size={14} />
                <span>เพิ่มข้อมูล</span>
              </button>
            )}

            {onImport && (
              <button
                type="button"
                onClick={onImport}
                title="เพิ่มหลายรายการจากไฟล์ Excel"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-emerald-600/40 bg-background px-3.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-500/10 dark:text-emerald-400"
              >
                <UploadIcon size={14} />
                <span>Import Excel</span>
              </button>
            )}

            {onExport && <ExportButton onClick={onExport} />}
          </div>
        )}
      </div>

      <form onSubmit={onSearchSubmit} className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative min-w-0 flex-1">
          <SearchIcon
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={queryPlaceholder}
            aria-label="ค้นหา"
            className={`${fieldClass} pl-9 pr-3.5 placeholder:text-muted-foreground`}
          />
        </div>

        <select
          value={filter1}
          onChange={(e) => onFilter1Change(e.target.value)}
          aria-label={filter1DefaultLabel}
          className={`${fieldClass} px-3 md:w-52`}
        >
          <option value="all">{filter1DefaultLabel}</option>
          {filter1Options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {filter2Options !== undefined && (
          <select
            value={filter2}
            onChange={(e) => onFilter2Change(e.target.value)}
            aria-label={filter2DefaultLabel}
            className={`${fieldClass} px-3 md:w-52`}
          >
            <option value="all">{filter2DefaultLabel}</option>
            {filter2Options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        <button
          type="submit"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-5 text-xs font-medium text-white transition-colors hover:bg-sky-700"
        >
          <SearchIcon size={14} />
          <span>ค้นหา</span>
        </button>
      </form>
    </section>
  );
}

/** ปุ่มส่งออก Excel (ใช้ใน FilterToolbarCard และหน้าที่มีแถบค้นหาของตัวเอง) */
export function ExportButton({
  onClick,
  disabled,
  label = "Export Excel",
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title="ส่งออกรายการที่กรองอยู่เป็นไฟล์ Excel"
      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-emerald-600/40 bg-background px-3.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-50 dark:text-emerald-400"
    >
      <DownloadIcon size={14} />
      <span>{label}</span>
    </button>
  );
}

/**
 * เลขหน้าที่แสดงในปุ่มแบ่งหน้า: หน้าแรก หน้าสุดท้าย และรอบ ๆ หน้าปัจจุบัน (null = …)
 * เช่น 1 … 4 5 6 … 20 (หน้าเยอะ ๆ เช่น บันทึกการใช้งาน จะไม่ล้นแถว)
 */
function pageWindow(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((n) => pages.add(n));
  if (current >= total - 2)
    [total - 3, total - 2, total - 1].forEach((n) => pages.add(n));
  const sorted = [...pages]
    .filter((n) => n >= 1 && n <= total)
    .sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

export function TableCardShell({
  pageSize,
  onPageSizeChange,
  quickSearch,
  onQuickSearchChange,
  currentPage,
  totalPages,
  totalCount,
  onPageChange,
  newestFirst,
  onToggleSort,
  actions,
  children,
}: {
  pageSize: number;
  onPageSizeChange: (size: number) => void;
  /** ไม่ส่ง onQuickSearchChange มา = ไม่มีช่องกรองในตาราง (เช่น หน้าที่ค้นหาที่ API) */
  quickSearch?: string;
  onQuickSearchChange?: (val: string) => void;
  currentPage: number;
  totalPages: number;
  totalCount: number;
  onPageChange: (page: number) => void;
  /** ไม่ส่ง onToggleSort มา = ไม่มีปุ่มเรียงข้อมูล */
  newestFirst?: boolean;
  onToggleSort?: () => void;
  /** ปุ่มเพิ่มเติมบนแถบหัวตาราง ต่อจากปุ่มเรียงข้อมูล */
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const startEntry = totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endEntry = Math.min(currentPage * pageSize, totalCount);

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>แสดงรายการ :</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="จำนวนรายการต่อหน้า"
            className="h-8 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground outline-none focus:border-primary"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
          {onToggleSort && (
            <button
              type="button"
              onClick={onToggleSort}
              title="สลับลำดับการเรียง"
              className="ml-2 inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <span>{newestFirst ? "NEW → OLD" : "OLD → NEW"}</span>
            </button>
          )}
          {actions}
        </div>

        {onQuickSearchChange && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>ค้นหา :</span>
            <div className="relative">
              <input
                type="text"
                value={quickSearch ?? ""}
                onChange={(e) => onQuickSearchChange(e.target.value)}
                placeholder="กรองในตาราง..."
                className="h-8 w-52 rounded-md border border-border bg-background pl-2.5 pr-8 text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary"
              />
              <SearchIcon
                size={13}
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
            </div>
          </div>
        )}
      </div>

      <div className="overflow-x-auto">{children}</div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 px-5 py-3.5 text-xs text-muted-foreground">
        <p>
          แสดง {startEntry.toLocaleString()} ถึง {endEntry.toLocaleString()}{" "}
          จากทั้งหมด {totalCount.toLocaleString()} รายการ
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeftIcon size={13} />
            <span>ก่อนหน้า</span>
          </button>

          {pageWindow(currentPage, totalPages).map((page, i) =>
            page === null ? (
              <span key={`gap-${i}`} className="px-1 text-muted-foreground">
                …
              </span>
            ) : (
              <button
                key={page}
                type="button"
                onClick={() => onPageChange(page)}
                className={`h-8 min-w-8 rounded-md px-2 text-xs font-medium transition-colors ${
                  page === currentPage
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-background text-foreground hover:bg-muted"
                }`}
              >
                {page}
              </button>
            ),
          )}

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>ถัดไป</span>
            <ChevronRightIcon size={13} />
          </button>
        </div>
      </div>
    </section>
  );
}

export function RowActions({
  label,
  onView,
  onQr,
  onEdit,
  onDelete,
}: {
  label: string;
  onView: () => void;
  /** ไม่ส่งมา = ไม่แสดงปุ่มดู QR code */
  onQr?: () => void;
  onEdit?: () => void;
  /** ไม่ส่งมา = ไม่แสดงปุ่มลบ */
  onDelete?: () => void;
}) {
  return (
    <div className="flex items-center justify-center gap-1.5">
      <button
        type="button"
        onClick={onView}
        title="ดูรายละเอียด"
        aria-label={`ดูรายละเอียด ${label}`}
        className="flex h-7 w-7 items-center justify-center rounded-md text-sky-500 transition-colors hover:bg-sky-500/10"
      >
        <SearchIcon size={14} />
      </button>
      {onQr && (
        <button
          type="button"
          onClick={onQr}
          title="ดู QR code"
          aria-label={`ดู QR code ${label}`}
          className="flex h-7 w-7 items-center justify-center rounded-md text-violet-500 transition-colors hover:bg-violet-500/10"
        >
          <QrCodeIcon size={14} />
        </button>
      )}
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          title="แก้ไขข้อมูล"
          aria-label={`แก้ไข ${label}`}
          className="flex h-7 w-7 items-center justify-center rounded-md text-amber-500 transition-colors hover:bg-amber-500/10"
        >
          <PencilIcon size={14} />
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          title="ลบรายการ"
          aria-label={`ลบ ${label}`}
          className="flex h-7 w-7 items-center justify-center rounded-md text-rose-500 transition-colors hover:bg-rose-500/10"
        >
          <Trash2Icon size={14} />
        </button>
      )}
    </div>
  );
}

export function ModalShell({
  title,
  onClose,
  maxWidth = "max-w-md",
  children,
}: {
  title: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useModalBehavior(onClose);

  return (
    <div
      className="animate-overlay-in fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`animate-modal-in flex max-h-[calc(100vh-2rem)] w-full ${maxWidth} flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h3 className="text-[15px] font-semibold text-foreground">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="-mr-1 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="ปิดหน้าต่าง"
          >
            <XIcon size={16} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

// ใช้ร่วมกันทุก modal: กด Esc เพื่อปิด และล็อกการเลื่อนหน้าหลังขณะเปิด
export function useModalBehavior(onClose: () => void) {
  // เก็บ onClose ล่าสุดใน ref ไม่ต้องผูก listener ใหม่ทุกครั้งที่ parent render
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", handleEsc);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleEsc);
      document.body.style.overflow = prevOverflow;
    };
  }, []);
}

/* ========================================================================== */
/* Attachment Field Helper for Add/Edit Device Form                           */
/* ========================================================================== */

export function AttachmentUploadSlot({
  label,
  fileName,
  required = false,
  onSelectFile,
  onClearFile,
}: {
  label: string;
  /** ชื่อไฟล์ที่เลือกใหม่ หรือชื่อไฟล์เดิมที่บันทึกไว้แล้ว */
  fileName?: string;
  required?: boolean;
  onSelectFile: (file: File) => void;
  /** ไม่ส่งมา = ไม่มีปุ่มล้างไฟล์ (เช่น รูปเดิมที่บันทึกแล้ว ให้เลือกไฟล์ใหม่แทนที่ได้อย่างเดียว) */
  onClearFile?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [fileError, setFileError] = useState("");

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!PICTURE_ACCEPT.split(",").includes(file.type)) {
      setFileError("รองรับเฉพาะไฟล์ .jpg, .png, .webp");
      e.target.value = "";
      return;
    }
    if (file.size > PICTURE_MAX_BYTES) {
      setFileError("ไฟล์มีขนาดเกิน 5 MB");
      e.target.value = "";
      return;
    }
    setFileError("");
    onSelectFile(file);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-foreground">
          {label}
          {required && <span className="ml-0.5 text-rose-500">*</span>}
        </span>
        <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-500 dark:bg-rose-500/10">
          *รูปภาพควรมีขนาดไม่เกิน 5 MB
        </span>
      </div>
      <div className="flex overflow-hidden rounded-lg border border-border bg-background">
        <input
          type="text"
          readOnly
          value={fileName ?? ""}
          placeholder="ยังไม่ได้เลือกไฟล์"
          className="h-9 min-w-0 flex-1 bg-transparent px-3 text-xs text-foreground outline-none placeholder:text-muted-foreground/60"
        />
        {fileName && onClearFile && (
          <button
            type="button"
            onClick={() => {
              onClearFile();
              if (inputRef.current) inputRef.current.value = "";
            }}
            className="px-2 text-muted-foreground hover:text-rose-500"
            title="ล้างไฟล์"
            aria-label={`ล้างไฟล์ ${label}`}
          >
            <XIcon size={13} />
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={PICTURE_ACCEPT}
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="h-9 shrink-0 border-l border-border bg-muted px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-muted/80"
        >
          อัพโหลดไฟล์
        </button>
      </div>
      {fileError && <p className="text-[11px] text-rose-500">{fileError}</p>}
    </div>
  );
}
