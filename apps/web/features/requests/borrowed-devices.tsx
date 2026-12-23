"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cancelExtension, requestExtension, type ProfileDevice } from "@/lib/api";
import { errorMessage } from "@/lib/utils";
import { ConfirmDialog, DialogSubject } from "@/components/ui/confirm-dialog";
import { Field, TextInput, inputClass } from "@/components/ui/form-fields";
import { AlertTriangleIcon, CalendarIcon } from "@/components/ui/icons";
import { formatDate } from "@/features/requests/format";

/** เตือนล่วงหน้ากี่วันก่อนครบกำหนดคืน (ตรงกับ API) */
const DUE_SOON_DAYS = 3;

/** วันนี้ตามเวลาไทย (YYYY-MM-DD) */
const thaiToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const addDays = (ymd: string, n: number) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const daysUntil = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const [ty, tm, td] = thaiToday().split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 864e5);
};

const deviceLabel = (d: ProfileDevice) =>
  [d.device_type, d.asset_code].filter(Boolean).join(" ") + (d.device_name ? ` · ${d.device_name}` : "");

/**
 * เครื่องที่ผู้ใช้ยืมอยู่ (มีกำหนดคืน): ใกล้ครบ/เกินกำหนดขึ้นสีเตือน และขอขยายเวลาได้ (IT อนุมัติ)
 * ไม่มีเครื่องที่ยืม = ไม่แสดง
 */
export function BorrowedDevices({ devices }: { devices: ProfileDevice[] }) {
  const router = useRouter();
  const borrowed = devices
    .filter((d): d is ProfileDevice & { due_date: string } => !!d.due_date)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
  const [extending, setExtending] = useState<(ProfileDevice & { due_date: string }) | null>(null);
  const [cancelling, setCancelling] = useState<ProfileDevice | null>(null);
  const [newDue, setNewDue] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (borrowed.length === 0) return null;

  const openExtend = (d: ProfileDevice & { due_date: string }) => {
    setExtending(d);
    setNewDue(addDays(d.due_date < thaiToday() ? thaiToday() : d.due_date, 7));
    setReason("");
    setError(null);
  };

  const handleExtend = async () => {
    if (!extending) return;
    if (!newDue) return setError("กรุณาเลือกวันที่ต้องการขยายถึง");
    if (!reason.trim()) return setError("กรุณาระบุเหตุผลที่ขอขยายเวลา");
    setBusy(true);
    setError(null);
    try {
      await requestExtension({ assignment_id: extending.assignment_id, new_due: newDue, reason: reason.trim() });
      setExtending(null);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "ส่งคำขอไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelling?.pending_extension_id) return;
    setBusy(true);
    setError(null);
    try {
      await cancelExtension(cancelling.pending_extension_id);
      setCancelling(null);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "ยกเลิกไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <div className="border-b border-border px-6 py-4">
        <h2 className="text-sm font-semibold text-foreground">เครื่องที่ยืมอยู่</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          ถ้ายังต้องใช้ต่อ กด &quot;ขอขยายเวลา&quot; ก่อนครบกำหนด แล้วรอฝ่าย IT อนุมัติ
        </p>
      </div>
      <ul className="divide-y divide-border/70">
        {borrowed.map((d) => {
          const left = daysUntil(d.due_date);
          const overdue = left < 0;
          const soon = !overdue && left <= DUE_SOON_DAYS;
          return (
            <li key={d.assignment_id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5">
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    overdue
                      ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                      : soon
                        ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  {overdue || soon ? <AlertTriangleIcon size={15} /> : <CalendarIcon size={15} />}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-foreground">{deviceLabel(d)}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    กำหนดคืน {formatDate(d.due_date)}
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-2xs font-semibold ${
                        overdue
                          ? "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                          : soon
                            ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {overdue ? `เกินกำหนด ${-left} วัน` : left === 0 ? "ครบกำหนดวันนี้" : `อีก ${left} วัน`}
                    </span>
                  </p>
                  {d.pending_extension_due ? (
                    <p className="mt-1 text-2xs font-medium text-sky-700 dark:text-sky-300">
                      ขอขยายถึง {formatDate(d.pending_extension_due)} · รอฝ่าย IT อนุมัติ
                    </p>
                  ) : (
                    d.extension_rejected_note && (
                      <p className="mt-1 text-2xs text-rose-700 dark:text-rose-300">
                        คำขอขยายเวลาครั้งล่าสุดไม่ได้รับอนุมัติ: {d.extension_rejected_note}
                      </p>
                    )
                  )}
                </div>
              </div>
              {d.pending_extension_id ? (
                <button
                  type="button"
                  onClick={() => {
                    setCancelling(d);
                    setError(null);
                  }}
                  className="inline-flex h-8 items-center whitespace-nowrap rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  ยกเลิกคำขอ
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openExtend(d)}
                  className={`inline-flex h-8 items-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold shadow-sm transition-colors ${
                    overdue || soon
                      ? "bg-primary text-primary-foreground hover:bg-primary/90"
                      : "border border-border bg-card text-foreground hover:bg-muted"
                  }`}
                >
                  ขอขยายเวลา
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {extending && (
        <ConfirmDialog
          tone="info"
          icon={CalendarIcon}
          title="ขอขยายเวลายืม"
          subject={
            <DialogSubject
              title={deviceLabel(extending)}
              subtitle={`กำหนดคืนเดิม ${formatDate(extending.due_date)}`}
            />
          }
          note="ฝ่าย IT จะเห็นคำขอนี้ เมื่ออนุมัติแล้วกำหนดคืนจะเปลี่ยนให้เอง"
          error={error}
          confirmLabel="ส่งคำขอ"
          busyLabel="กำลังส่ง..."
          cancelLabel="ปิด"
          busy={busy}
          onConfirm={handleExtend}
          onClose={() => !busy && setExtending(null)}
        >
          <div className="mt-4 space-y-3 text-left">
            <Field label="ขอขยายถึงวันที่" required>
              <TextInput
                type="date"
                size="sm"
                value={newDue}
                min={addDays(extending.due_date < thaiToday() ? thaiToday() : extending.due_date, 1)}
                onChange={(e) => setNewDue(e.target.value)}
              />
            </Field>
            <Field label="เหตุผล" required>
              <textarea
                rows={3}
                maxLength={255}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="เช่น งานโครงการยังไม่เสร็จ ต้องใช้ต่ออีก 1 สัปดาห์"
                className={`${inputClass("sm")} h-auto py-2 leading-relaxed`}
              />
            </Field>
          </div>
        </ConfirmDialog>
      )}

      {cancelling && (
        <ConfirmDialog
          tone="warning"
          title="ยกเลิกคำขอขยายเวลา?"
          subject={
            <DialogSubject
              title={deviceLabel(cancelling)}
              subtitle={`ขอขยายถึง ${formatDate(cancelling.pending_extension_due)}`}
            />
          }
          error={error}
          confirmLabel="ยกเลิกคำขอ"
          busyLabel="กำลังยกเลิก..."
          cancelLabel="ไม่ยกเลิก"
          busy={busy}
          onConfirm={handleCancel}
          onClose={() => !busy && setCancelling(null)}
        />
      )}
    </section>
  );
}
