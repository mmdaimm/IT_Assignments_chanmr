"use client";

import { useState, type ReactNode } from "react";
import { reviewExtension, type DueExtension } from "@/lib/api";
import { errorMessage } from "@/lib/utils";
import { ConfirmDialog, DialogSubject } from "@/components/ui/confirm-dialog";
import { inputClass } from "@/components/ui/form-fields";
import { CheckCircleIcon, XIcon } from "@/components/ui/icons";
import { formatDate } from "@/features/requests/format";
import { btnIconDanger, btnSuccess } from "@/features/requests/request-table-ui";

/* ========================================================================== */
/* คำขอขยายเวลายืม ในตารางจัดการใบขอ (หน้า /handle-request)                      */
/* - รอ IT = แท็บรอดำเนินการ · อนุมัติ/ไม่อนุมัติ/ยกเลิก = แท็บเสร็จสิ้น                  */
/* - อนุมัติ = เปลี่ยนกำหนดคืนให้เลย (เก็บในประวัติการเปลี่ยนกำหนดคืน) · ไม่อนุมัติ ต้องมีเหตุผล */
/* ========================================================================== */

export type ExtensionStatus = DueExtension["status"];

export const extensionDeviceText = (x: DueExtension) =>
  [x.device_type, x.asset_code, [x.brand, x.model].filter(Boolean).join(" ")].filter(Boolean).join(" · ");

/** จำนวนวันที่ขอเพิ่มจากกำหนดเดิม */
const extraDays = (x: DueExtension) =>
  Math.round((Date.parse(x.new_due) - Date.parse(x.old_due)) / 864e5);

const RESULT: Record<ExtensionStatus, { label: string; style: string }> = {
  PENDING: { label: "รออนุมัติ", style: "bg-sky-500/10 text-sky-700 dark:text-sky-300" },
  APPROVED: { label: "อนุมัติแล้ว", style: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  REJECTED: { label: "ไม่อนุมัติ", style: "bg-rose-500/10 text-rose-700 dark:text-rose-300" },
  CANCELLED: { label: "ผู้ยืมยกเลิก", style: "bg-muted text-muted-foreground" },
};

/** 1 แถวของคำขอขยายเวลา คอลัมน์เดียวกับใบขอ (No. เอกสาร ผู้ขอ คำขอ ความคืบหน้า ผลการอนุมัติ จัดการ) */
export function ExtensionRow({
  x,
  no,
  waiting,
  onReview,
}: {
  x: DueExtension;
  no: number;
  /** ข้อความ "รอ IT: ... · ค้าง n วัน" (เฉพาะคำขอที่ยังรอ) */
  waiting: ReactNode;
  onReview: (x: DueExtension, status: "APPROVED" | "REJECTED") => void;
}) {
  const pending = x.status === "PENDING";
  const cancelled = x.status === "CANCELLED";
  const result = RESULT[x.status];
  return (
    <tr
      className={`border-b border-border/70 align-top transition-colors hover:bg-muted/30 ${
        cancelled ? "text-muted-foreground" : ""
      }`}
    >
      <td className="px-4 py-4 text-center text-xs tabular-nums text-muted-foreground">{no}</td>

      {/* เอกสาร: คำขอขยายเวลาไม่มีเอกสาร */}
      <td className="px-4 py-4">
        <span
          className={`whitespace-nowrap text-[13px] font-semibold ${
            cancelled ? "text-muted-foreground line-through" : "text-foreground"
          }`}
        >
          ขยายเวลายืม
        </span>
        <span className="mt-1 block whitespace-nowrap text-2xs text-muted-foreground">
          ขอเมื่อ {formatDate(x.created_at)}
        </span>
      </td>

      {/* ผู้ขอ */}
      <td className="px-4 py-4">
        <span className="block whitespace-nowrap font-medium text-foreground">{x.employee_name}</span>
        <span className="mt-0.5 block whitespace-nowrap text-2xs text-muted-foreground">
          {[x.employee_code, x.department].filter(Boolean).join(" · ")}
        </span>
      </td>

      {/* คำขอ */}
      <td className="px-4 py-4">
        <div className="flex items-center gap-2">
          <span className="shrink-0 rounded-md bg-sky-500/10 px-2 py-0.5 text-2xs font-semibold text-sky-700 ring-1 ring-inset ring-sky-500/20 dark:text-sky-300">
            ขยายเวลา
          </span>
          <span className="whitespace-nowrap font-medium text-foreground">{x.device_type}</span>
        </div>
        <span className="mt-1 block max-w-64 truncate text-2xs text-muted-foreground">
          เครื่อง: {extensionDeviceText(x)}
        </span>
        <span className="mt-0.5 block whitespace-nowrap text-2xs text-foreground">
          กำหนดคืน {formatDate(x.old_due)} → <span className="font-semibold">{formatDate(x.new_due)}</span>
          <span className="ml-1 text-muted-foreground">(+{extraDays(x)} วัน)</span>
        </span>
        <span className="mt-0.5 block max-w-64 truncate text-2xs text-muted-foreground" title={x.reason}>
          เหตุผล: {x.reason}
        </span>
      </td>

      {/* ความคืบหน้า */}
      <td className="w-64 px-4 py-4">
        <span
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-medium ${result.style}`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {pending ? "รอ IT พิจารณา" : result.label}
        </span>
        {pending && <span className="mt-1.5 block text-2xs">{waiting}</span>}
      </td>

      {/* ผลการอนุมัติ */}
      <td className="min-w-44 max-w-56 px-4 py-4">
        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-medium ${result.style}`}>
          {result.label}
        </span>
        {x.reviewed_at && (
          <span className="mt-1 block text-2xs text-muted-foreground">
            {x.reviewed_by_name && `โดย ${x.reviewed_by_name} · `}
            {formatDate(x.reviewed_at)}
          </span>
        )}
        {x.review_note && (
          <span className="mt-0.5 block text-2xs text-muted-foreground">
            {x.status === "REJECTED" ? "เหตุผล" : "หมายเหตุ"}: {x.review_note}
          </span>
        )}
      </td>

      {/* จัดการ */}
      <td className="px-5 py-4">
        {pending && (
          <div className="flex items-center justify-end gap-1.5">
            <button type="button" onClick={() => onReview(x, "APPROVED")} className={btnSuccess}>
              <CheckCircleIcon size={13} />
              อนุมัติ
            </button>
            <button
              type="button"
              onClick={() => onReview(x, "REJECTED")}
              title="ไม่อนุมัติ"
              aria-label={`ไม่อนุมัติคำขอขยายเวลาของ ${x.employee_name}`}
              className={btnIconDanger}
            >
              <XIcon size={15} />
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}

/** หน้าต่างอนุมัติ/ไม่อนุมัติคำขอขยายเวลา (ไม่อนุมัติต้องมีเหตุผล) */
export function ExtensionReviewDialog({
  x,
  status,
  onDone,
  onFailed,
  onClose,
}: {
  x: DueExtension;
  status: "APPROVED" | "REJECTED";
  onDone: (saved: DueExtension) => void;
  /** บันทึกไม่สำเร็จ (เช่น มีคนดำเนินการไปแล้ว) ควรโหลดข้อมูลใหม่ */
  onFailed: () => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const approve = status === "APPROVED";

  const handleReview = async () => {
    const trimmed = note.trim();
    if (!approve && !trimmed) return setError("กรุณาระบุเหตุผล");
    setBusy(true);
    setError(null);
    try {
      onDone(await reviewExtension(x.id, status, trimmed || null));
    } catch (err) {
      setError(errorMessage(err, "บันทึกไม่สำเร็จ"));
      onFailed();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      tone={approve ? "success" : "warning"}
      title={approve ? "อนุมัติการขยายเวลายืม?" : "ไม่อนุมัติการขยายเวลายืม?"}
      subject={
        <DialogSubject
          title={`${x.employee_name} · ${extensionDeviceText(x)}`}
          subtitle={`${formatDate(x.old_due)} → ${formatDate(x.new_due)} · ${x.reason}`}
        />
      }
      note={
        approve
          ? "กำหนดคืนจะเปลี่ยนเป็นวันที่ขอทันที และบันทึกไว้ในประวัติการเปลี่ยนกำหนดคืน"
          : "ผู้ยืมจะเห็นเหตุผลนี้ กำหนดคืนเดิมไม่เปลี่ยน"
      }
      error={error}
      confirmLabel={approve ? "อนุมัติ" : "ไม่อนุมัติ"}
      busyLabel="กำลังบันทึก..."
      cancelLabel="ปิด"
      busy={busy}
      onConfirm={handleReview}
      onClose={() => !busy && onClose()}
    >
      <label className="mt-4 block">
        <span className="mb-1.5 block text-xs font-semibold text-foreground">
          {approve ? "หมายเหตุ (ถ้ามี)" : "เหตุผล"}
          {!approve && <span className="ml-0.5 text-rose-500">*</span>}
        </span>
        <textarea
          rows={3}
          maxLength={255}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={approve ? "" : "เช่น มีคนรอใช้เครื่องนี้ กรุณาคืนตามกำหนด"}
          className={`${inputClass("sm")} h-auto py-2 leading-relaxed`}
        />
      </label>
    </ConfirmDialog>
  );
}
