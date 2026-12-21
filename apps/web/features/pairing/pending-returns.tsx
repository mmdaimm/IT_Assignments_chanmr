"use client";

import { useState } from "react";
import {
  updateAssignment,
  upgradeDeviceText,
  type DeviceAssignmentRow,
  type DeviceRequest,
} from "@/lib/api";
import { ACCESSORIES, RECEIPT_RESULTS } from "@/lib/constants";
import { errorMessage, today } from "@/lib/utils";
import { inputClass } from "@/components/ui/form-fields";
import { ConfirmDialog, DialogSubject } from "@/components/ui/confirm-dialog";
import { Undo2Icon } from "@/components/ui/icons";
import { RequestDocLinks } from "@/features/requests/request-doc-links";

/* ========================================================================== */
/* ใบขอคืนที่อนุมัติแล้ว รอ IT กดบันทึกคืน (ระบบไม่บันทึกคืนให้อัตโนมัติ)                    */
/* ใบผูกกับการจับคู่ที่ผู้ขอถืออยู่ตอนส่งใบ (return_assignment_id) ใบหายไปเองเมื่อการจับคู่นั้น    */
/* ถูกบันทึกคืนแล้ว (จากที่นี่หรือหน้ารายการจับคู่) จับคู่เครื่องเดิมใหม่ภายหลังใบเก่าไม่กลับมา        */
/* ========================================================================== */

type PendingReturn = {
  request: DeviceRequest;
  assignment: DeviceAssignmentRow;
};

/** ใบขอคืนที่การจับคู่ของใบ (ตอนส่งใบ) ยังไม่ถูกบันทึกคืน */
export function pendingReturns(
  requests: DeviceRequest[],
  assignments: DeviceAssignmentRow[],
): PendingReturn[] {
  return requests.flatMap((request) => {
    const assignment = assignments.find(
      (a) => a.id === request.return_assignment_id && a.returned_at === null,
    );
    return assignment ? [{ request, assignment }] : [];
  });
}

export function PendingReturns({
  items,
  onReturned,
}: {
  items: PendingReturn[];
  /** บันทึกคืนแล้ว (ให้หน้าโหลดประวัติการจับคู่ใหม่) */
  onReturned: (saved: DeviceAssignmentRow) => void;
}) {
  const [returning, setReturning] = useState<PendingReturn | null>(null);
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (items.length === 0) return null;

  const open = (item: PendingReturn) => {
    setDate(today());
    setError(null);
    setReturning(item);
  };

  const handleReturn = async () => {
    if (!returning || !date) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await updateAssignment(returning.assignment.id, {
        returned_at: date,
      });
      onReturned(saved);
      setReturning(null);
    } catch (err) {
      setError(errorMessage(err, "บันทึกการคืนอุปกรณ์ไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-amber-500/40 bg-card shadow-xs">
      <div className="border-b border-amber-500/30 bg-amber-50 px-5 py-3 dark:bg-amber-500/10">
        <h2 className="text-sm font-semibold text-amber-800 dark:text-amber-300">
          รอบันทึกคืนตามใบขอคืน ({items.length})
        </h2>
        <p className="mt-0.5 text-xs text-amber-700/90 dark:text-amber-300/80">
          ใบขอคืนที่อนุมัติแล้ว ตรวจรับเครื่องแล้วกด &quot;บันทึกคืน&quot;
          เครื่องจะกลับมาว่างพร้อมให้จับคู่ใหม่
        </p>
      </div>
      <ul className="divide-y divide-border/70">
        {items.map(({ request: r, assignment: a }) => {
          const result = RECEIPT_RESULTS.find(
            (x) => x.value === r.receipt_result,
          );
          const accessories = ACCESSORIES.filter((x) =>
            r.receipt_accessories.includes(x.value),
          )
            .map((x) => x.label)
            .join(", ");
          return (
            <li
              key={r.id}
              className="flex flex-col gap-3 px-5 py-3 text-[13px] md:flex-row md:items-center"
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground">
                  {a.device_name}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {[
                      a.device_type,
                      a.serial_number && `S/N ${a.serial_number}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  ผู้คืน: {a.employee_code} · {a.first_name} {a.last_name} · เบิกเมื่อ{" "}
                  {a.assigned_at}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  <span className="rounded bg-amber-500/10 px-1.5 py-0.5 font-medium text-amber-700 dark:text-amber-300">
                    ใบคืน {r.request_no}
                  </span>
                  {result && ` · ผลการรับมอบ: ${result.label}`}
                  {accessories && ` · อุปกรณ์เสริมที่ได้รับคืน: ${accessories}`}
                </p>
                {r.receipt_upgrade_items && (
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    รายละเอียด: {r.receipt_upgrade_items}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <RequestDocLinks request={r} signedOnly />
                <button
                  type="button"
                  onClick={() => open({ request: r, assignment: a })}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-medium text-white transition-colors hover:bg-amber-700"
                >
                  <Undo2Icon size={14} />
                  บันทึกคืน
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {returning && (
        <ConfirmDialog
          tone="info"
          icon={Undo2Icon}
          title="บันทึกคืนอุปกรณ์?"
          description="อุปกรณ์จะกลับมาพร้อมให้เบิกใช้งานได้อีกครั้ง ถ้าเครื่องชำรุดให้เปลี่ยนสถานะเป็นส่งซ่อมที่หน้ารายชื่ออุปกรณ์"
          subject={
            <DialogSubject
              badge={returning.assignment.device_type.slice(0, 2)}
              title={upgradeDeviceText({
                ...returning.assignment,
                id: returning.assignment.device_id,
              })}
              subtitle={`ผู้คืน ${returning.assignment.first_name} ${returning.assignment.last_name} · ใบคืน ${returning.request.request_no}`}
            />
          }
          error={error}
          busy={busy}
          busyLabel="กำลังบันทึก..."
          confirmLabel="บันทึกคืน"
          onConfirm={handleReturn}
          onClose={() => !busy && setReturning(null)}
        >
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">
              วันที่คืน
            </span>
            <input
              type="date"
              required
              min={returning.assignment.assigned_at}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputClass()}
            />
          </label>
        </ConfirmDialog>
      )}
    </div>
  );
}
