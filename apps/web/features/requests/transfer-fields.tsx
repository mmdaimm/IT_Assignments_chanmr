"use client";

import { MAX_QUANTITY, type Employee } from "@/lib/api";
import { Field, SelectInput } from "@/components/ui/form-fields";

/** เครื่องที่ผู้โอนถืออยู่ 1 เครื่อง lock = เหตุผลที่โอนไม่ได้ (null = เลือกได้) */
export type TransferDeviceOption = { id: number; label: string; lock: string | null };

/**
 * เหตุผลที่โอนเครื่องนี้ไม่ได้ (ตรงกับที่ API ตรวจ) null = โอนได้
 * เครื่องยืมต้องคืนก่อนแล้วให้ผู้รับส่งใบขอยืมเอง
 */
export const transferLock = (d: {
  due_date: string | null;
  open_return_no?: string | null;
  open_upgrade_no?: string | null;
  open_transfer_no?: string | null;
}) =>
  d.due_date
    ? "เครื่องยืม ต้องคืนก่อน"
    : d.open_transfer_no
      ? `อยู่ในใบโอนย้าย ${d.open_transfer_no}`
      : d.open_return_no
        ? `มีใบขอคืนค้างอยู่ ${d.open_return_no}`
        : d.open_upgrade_no
          ? `มีใบขออัพเกรดรออนุมัติ ${d.open_upgrade_no}`
          : null;

/** ตัวเลือกผู้รับโอน: พนักงานที่ยังทำงานอยู่ ยกเว้นผู้โอน เรียงตามรหัสพนักงาน */
export const recipientOptions = (employees: Employee[], ownerId: number | null) =>
  employees
    .filter((e) => e.status === "ACTIVE" && e.id !== ownerId)
    .sort((a, b) => a.employee_code.localeCompare(b.employee_code))
    .map((e) => ({
      value: String(e.id),
      label: [e.employee_code, `${e.first_name} ${e.last_name}`, e.department].filter(Boolean).join(" · "),
    }));

/**
 * ฟอร์มใบโอนย้าย: ติ๊กเครื่องที่จะโอน (กี่เครื่องก็ได้) + เลือกผู้รับโอน
 * ใช้ทั้งฟอร์มขอของพนักงาน และหน้าต่างที่ IT ออกใบแทน
 */
export function TransferFields({
  devices,
  picked,
  onToggle,
  recipients,
  recipientId,
  onRecipient,
  className = "",
}: {
  devices: TransferDeviceOption[];
  picked: number[];
  onToggle: (id: number) => void;
  /** null = กำลังโหลดรายชื่อ */
  recipients: { value: string; label: string }[] | null;
  recipientId: string;
  onRecipient: (id: string) => void;
  className?: string;
}) {
  const full = picked.length >= MAX_QUANTITY;
  return (
    <div className={`grid gap-4 lg:grid-cols-2 ${className}`}>
      <Field label={`อุปกรณ์ที่ต้องการโอนย้าย (เลือกแล้ว ${picked.length} เครื่อง)`} required>
        {devices.length === 0 ? (
          <p className="rounded-lg border border-amber-500/40 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            ไม่มีอุปกรณ์ที่ถืออยู่ในระบบ จึงโอนย้ายไม่ได้
          </p>
        ) : (
          <div className="max-h-60 space-y-1 overflow-y-auto rounded-lg border border-border p-1.5">
            {devices.map((d) => {
              const checked = picked.includes(d.id);
              const disabled = !!d.lock || (full && !checked);
              return (
                <label
                  key={d.id}
                  className={`flex items-start gap-2.5 rounded-md px-2.5 py-2 text-[13px] transition-colors ${
                    disabled
                      ? "cursor-not-allowed text-muted-foreground"
                      : checked
                        ? "cursor-pointer bg-primary/10 text-foreground"
                        : "cursor-pointer text-foreground hover:bg-muted"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => onToggle(d.id)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                  />
                  <span className="min-w-0">
                    <span className="block">{d.label}</span>
                    {d.lock && (
                      <span className="block text-2xs text-amber-700 dark:text-amber-300">
                        โอนไม่ได้: {d.lock}
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        )}
        <p className="mt-1.5 text-2xs text-muted-foreground">
          เครื่องยืมโอนไม่ได้ ต้องคืนก่อนแล้วให้ผู้รับส่งใบขอยืมเอง
        </p>
      </Field>
      <Field label="ผู้รับโอน" required>
        <SelectInput
          required
          value={recipientId}
          onChange={(e) => onRecipient(e.target.value)}
          disabled={recipients === null}
          placeholder={recipients === null ? "กำลังโหลดรายชื่อ..." : "- เลือกพนักงานที่รับโอน -"}
          options={recipients ?? []}
        />
        <p className="mt-1.5 text-2xs text-muted-foreground">
          เฉพาะพนักงานที่ยังทำงานอยู่ · อนุมัติแล้วระบบย้ายเครื่องไปอยู่กับผู้รับทันที
        </p>
      </Field>
    </div>
  );
}
