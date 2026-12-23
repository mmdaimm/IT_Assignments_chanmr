"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { reviewExtension, type DueExtension } from "@/lib/api";
import { errorMessage } from "@/lib/utils";
import { useServerState } from "@/hooks";
import { ConfirmDialog, DialogSubject } from "@/components/ui/confirm-dialog";
import { inputClass } from "@/components/ui/form-fields";
import { CalendarIcon, CheckCircleIcon, XIcon } from "@/components/ui/icons";
import { formatDate } from "@/features/requests/format";
import { btnIconDanger, btnSuccess } from "@/features/requests/request-table-ui";

const deviceText = (x: DueExtension) =>
  [x.device_type, x.asset_code, [x.brand, x.model].filter(Boolean).join(" ")].filter(Boolean).join(" · ");

/** จำนวนวันที่ขอเพิ่มจากกำหนดเดิม */
const extraDays = (x: DueExtension) =>
  Math.round((Date.parse(x.new_due) - Date.parse(x.old_due)) / 864e5);

/**
 * คำขอขยายเวลายืมที่รอ IT (แสดงเหนือตารางใบขอ เฉพาะเมื่อมีคำขอค้าง)
 * อนุมัติ = เปลี่ยนกำหนดคืนให้เลย (เก็บในประวัติการเปลี่ยนกำหนดคืน) · ไม่อนุมัติ ต้องมีเหตุผล
 */
export function ExtensionRequests({ extensions }: { extensions: DueExtension[] }) {
  const router = useRouter();
  const [items, setItems] = useServerState(extensions);
  const [reviewing, setReviewing] = useState<{ x: DueExtension; status: "APPROVED" | "REJECTED" } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (items.length === 0) return null;

  const open = (x: DueExtension, status: "APPROVED" | "REJECTED") => {
    setReviewing({ x, status });
    setNote("");
    setError(null);
  };

  const handleReview = async () => {
    if (!reviewing) return;
    const trimmed = note.trim();
    if (reviewing.status === "REJECTED" && !trimmed) return setError("กรุณาระบุเหตุผล");
    setBusy(true);
    setError(null);
    try {
      await reviewExtension(reviewing.x.id, reviewing.status, trimmed || null);
      setItems((list) => list.filter((x) => x.id !== reviewing.x.id));
      setReviewing(null);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "บันทึกไม่สำเร็จ"));
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mb-4 overflow-hidden rounded-xl border border-sky-500/30 bg-card shadow-card">
      <div className="flex items-center gap-2 border-b border-border bg-sky-500/5 px-5 py-3">
        <CalendarIcon size={15} className="text-sky-600 dark:text-sky-400" />
        <h2 className="text-sm font-semibold text-foreground">คำขอขยายเวลายืม</h2>
        <span className="rounded-full bg-sky-500/10 px-2 py-0.5 text-2xs font-semibold text-sky-700 dark:text-sky-300">
          รอ IT {items.length}
        </span>
      </div>
      <ul className="divide-y divide-border/70">
        {items.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <div className="min-w-0 text-[13px]">
              <p className="font-medium text-foreground">
                {x.employee_name}
                <span className="ml-1.5 text-2xs font-normal text-muted-foreground">
                  {[x.employee_code, x.department].filter(Boolean).join(" · ")}
                </span>
              </p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{deviceText(x)}</p>
              <p className="mt-0.5 text-xs text-foreground">
                {formatDate(x.old_due)} → <span className="font-semibold">{formatDate(x.new_due)}</span>
                <span className="ml-1.5 text-2xs text-muted-foreground">(+{extraDays(x)} วัน)</span>
                <span className="ml-2 text-muted-foreground">เหตุผล: {x.reason}</span>
              </p>
              <p className="mt-0.5 text-2xs text-muted-foreground">ขอเมื่อ {formatDate(x.created_at)}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => open(x, "APPROVED")} className={btnSuccess}>
                <CheckCircleIcon size={13} />
                อนุมัติ
              </button>
              <button
                type="button"
                onClick={() => open(x, "REJECTED")}
                title="ไม่อนุมัติ"
                aria-label={`ไม่อนุมัติคำขอขยายเวลาของ ${x.employee_name}`}
                className={btnIconDanger}
              >
                <XIcon size={15} />
              </button>
            </div>
          </li>
        ))}
      </ul>

      {reviewing && (
        <ConfirmDialog
          tone={reviewing.status === "APPROVED" ? "success" : "warning"}
          title={reviewing.status === "APPROVED" ? "อนุมัติการขยายเวลายืม?" : "ไม่อนุมัติการขยายเวลายืม?"}
          subject={
            <DialogSubject
              title={`${reviewing.x.employee_name} · ${deviceText(reviewing.x)}`}
              subtitle={`${formatDate(reviewing.x.old_due)} → ${formatDate(reviewing.x.new_due)} · ${reviewing.x.reason}`}
            />
          }
          note={
            reviewing.status === "APPROVED"
              ? "กำหนดคืนจะเปลี่ยนเป็นวันที่ขอทันที และบันทึกไว้ในประวัติการเปลี่ยนกำหนดคืน"
              : "ผู้ยืมจะเห็นเหตุผลนี้ กำหนดคืนเดิมไม่เปลี่ยน"
          }
          error={error}
          confirmLabel={reviewing.status === "APPROVED" ? "อนุมัติ" : "ไม่อนุมัติ"}
          busyLabel="กำลังบันทึก..."
          cancelLabel="ปิด"
          busy={busy}
          onConfirm={handleReview}
          onClose={() => !busy && setReviewing(null)}
        >
          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">
              {reviewing.status === "REJECTED" ? "เหตุผล" : "หมายเหตุ (ถ้ามี)"}
              {reviewing.status === "REJECTED" && <span className="ml-0.5 text-rose-500">*</span>}
            </span>
            <textarea
              rows={3}
              maxLength={255}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                reviewing.status === "REJECTED" ? "เช่น มีคนรอใช้เครื่องนี้ กรุณาคืนตามกำหนด" : ""
              }
              className={`${inputClass("sm")} h-auto py-2 leading-relaxed`}
            />
          </label>
        </ConfirmDialog>
      )}
    </section>
  );
}
