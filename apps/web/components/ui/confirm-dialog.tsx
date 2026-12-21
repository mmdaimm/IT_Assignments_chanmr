"use client";

import { useId, type ReactNode } from "react";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  HelpCircleIcon,
  Trash2Icon,
  XIcon,
  type IconProps,
} from "@/components/ui/icons";
import { useModalBehavior } from "@/components/ui/management-views";

/* ========================================================================== */
/* หน้าต่างยืนยัน: ใช้ทุกหน้า หน้าตาจะได้เหมือนกัน                           */
/* ========================================================================== */

type Tone = "danger" | "warning" | "success" | "info";

const TONES: Record<
  Tone,
  {
    icon: React.FC<IconProps>;
    bar: string;
    iconWrap: string;
    button: string;
  }
> = {
  // ลบถาวร / ย้อนกลับไม่ได้
  danger: {
    icon: Trash2Icon,
    bar: "from-rose-500 via-rose-500 to-pink-500",
    iconWrap:
      "bg-rose-100 text-rose-600 ring-rose-50 dark:bg-rose-500/15 dark:text-rose-400 dark:ring-rose-500/5",
    button:
      "bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500/40 shadow-rose-600/25",
  },
  // เปลี่ยนสถานะ / มีผลต่อข้อมูลอื่น
  warning: {
    icon: AlertTriangleIcon,
    bar: "from-amber-400 via-amber-500 to-orange-500",
    iconWrap:
      "bg-amber-100 text-amber-600 ring-amber-50 dark:bg-amber-500/15 dark:text-amber-400 dark:ring-amber-500/5",
    button:
      "bg-amber-500 hover:bg-amber-600 focus-visible:ring-amber-500/40 shadow-amber-500/25",
  },
  // บันทึก / สำเร็จ
  success: {
    icon: CheckCircleIcon,
    bar: "from-emerald-400 via-emerald-500 to-teal-500",
    iconWrap:
      "bg-emerald-100 text-emerald-600 ring-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-400 dark:ring-emerald-500/5",
    button:
      "bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-500/40 shadow-emerald-600/25",
  },
  // ยืนยันทั่วไป
  info: {
    icon: HelpCircleIcon,
    bar: "from-sky-400 via-sky-500 to-indigo-500",
    iconWrap:
      "bg-sky-100 text-sky-600 ring-sky-50 dark:bg-sky-500/15 dark:text-sky-400 dark:ring-sky-500/5",
    button:
      "bg-sky-600 hover:bg-sky-700 focus-visible:ring-sky-500/40 shadow-sky-600/25",
  },
};

export function ConfirmDialog({
  tone,
  icon,
  title,
  description,
  subject,
  children,
  note,
  error,
  confirmLabel,
  busyLabel = "กำลังดำเนินการ...",
  cancelLabel = "ยกเลิก",
  busy = false,
  wide = false,
  onConfirm,
  onClose,
}: {
  tone: Tone;
  /** ไอคอนแทนค่าเริ่มต้นของ tone */
  icon?: React.FC<IconProps>;
  title: string;
  description?: ReactNode;
  /** กล่องเน้นรายการที่กำลังจะถูกกระทำ เช่น ชื่อพนักงาน/อุปกรณ์ */
  subject?: ReactNode;
  /** ช่องกรอกเพิ่มเติม เช่น วันที่ (อยู่ใน <form> ใช้ required ได้) */
  children?: ReactNode;
  /** ข้อความเตือนผลกระทบ แสดงในกล่องสีเหลือง */
  note?: ReactNode;
  error?: string | null;
  confirmLabel: string;
  busyLabel?: string;
  /** null = ไม่มีปุ่มยกเลิก (ใช้เป็นหน้าต่างแจ้งเตือน) */
  cancelLabel?: string | null;
  busy?: boolean;
  /** หน้าต่างกว้างขึ้น (มีช่องกรอกหลายช่อง) เลื่อนดูได้ถ้าสูงเกินจอ */
  wide?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const t = TONES[tone];
  const Icon = icon ?? t.icon;
  const titleId = useId();
  const descId = useId();
  // ระหว่างรอ API ห้ามปิด ไม่งั้นผู้ใช้ไม่เห็นผลลัพธ์/error
  const close = () => {
    if (!busy) onClose();
  };
  useModalBehavior(close);

  return (
    <div
      className="animate-overlay-in fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={close}
    >
      <form
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) onConfirm();
        }}
        className={`animate-modal-in relative w-full rounded-2xl border border-border bg-card shadow-2xl ${
          wide ? "max-h-[calc(100vh-2rem)] max-w-2xl overflow-y-auto" : "max-w-md overflow-hidden"
        }`}
      >
        <div className={`h-1.5 bg-gradient-to-r ${t.bar}`} />

        <button
          type="button"
          onClick={close}
          disabled={busy}
          className="absolute right-3 top-4 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
          aria-label="ปิดหน้าต่าง"
        >
          <XIcon size={16} />
        </button>

        <div className="px-6 pb-6 pt-7 text-center">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ring-8 ${t.iconWrap}`}
          >
            <Icon size={26} />
          </div>
          <h3
            id={titleId}
            className="mt-5 text-lg font-semibold tracking-tight text-foreground"
          >
            {title}
          </h3>
          {description && (
            <p
              id={descId}
              className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted-foreground"
            >
              {description}
            </p>
          )}

          {subject && (
            <div className="mt-5 rounded-xl border border-border bg-muted/50 px-4 py-3 text-left">
              {subject}
            </div>
          )}

          {children && <div className="mt-4 space-y-3 text-left">{children}</div>}

          {note && (
            <div className="mt-4 flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-left text-xs leading-relaxed text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
              <AlertTriangleIcon size={16} className="mt-px shrink-0" />
              <div>{note}</div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 flex gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-left text-xs leading-relaxed text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
            >
              <XIcon size={16} className="mt-px shrink-0" />
              <div>{error}</div>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border bg-muted/30 px-6 py-4 sm:flex-row">
          {cancelLabel !== null && (
            <button
              type="button"
              onClick={close}
              disabled={busy}
              // ปุ่มยกเลิกได้ focus ก่อน: กด Enter โดยไม่ตั้งใจจะไม่ยืนยันการกระทำ
              autoFocus
              className="h-10 shrink-0 rounded-xl border sm:flex-1 border-border bg-card px-4 text-[13px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              {cancelLabel}
            </button>
          )}
          <button
            type="submit"
            disabled={busy}
            autoFocus={cancelLabel === null}
            className={`inline-flex h-10 shrink-0 items-center sm:flex-1 justify-center gap-2 rounded-xl px-4 text-[13px] font-semibold text-white shadow-lg outline-none transition-colors focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-70 ${t.button}`}
          >
            {busy && (
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
              />
            )}
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ---------- ส่วนประกอบสำหรับใส่ใน subject ---------- */

// แถวแสดงรายการที่ถูกกระทำ: ตัวอักษรย่อ + ชื่อ + รายละเอียด
export function DialogSubject({
  title,
  subtitle,
  badge,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  badge?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      {badge && (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-card text-sm font-semibold text-foreground shadow-card ring-1 ring-border">
          {badge}
        </div>
      )}
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-foreground">{title}</p>
        {subtitle && (
          <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

// แสดงการเปลี่ยนสถานะ: [สถานะเดิม] → [สถานะใหม่]
export function StatusTransition({
  from,
  to,
}: {
  from: { label: string; dot: string };
  to: { label: string; dot: string };
}) {
  const pill = (s: { label: string; dot: string }, strong: boolean) => (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        strong
          ? "bg-card text-foreground shadow-card ring-1 ring-border"
          : "text-muted-foreground"
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
  return (
    <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
      <span className="text-xs text-muted-foreground">สถานะ</span>
      {pill(from, false)}
      <ArrowRightIcon size={14} className="text-muted-foreground" />
      {pill(to, true)}
    </div>
  );
}
