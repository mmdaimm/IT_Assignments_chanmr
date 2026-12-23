import type { DeviceRequest, RequestType } from "@/lib/api";
import { DOC_STATUS_LABEL, DOC_STATUS_STYLE, REQUEST_TYPE_LABEL, type DocStatus } from "@/lib/constants";

/* ชิ้นส่วนที่ใช้ร่วมกันในตารางใบขอ (ใบขอของฉัน / จัดการใบขออุปกรณ์) ให้หน้าตาเป็นชุดเดียวกัน */

export const btnPrimary =
  "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90";
export const btnSuccess =
  "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700";
export const btnOutline =
  "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted";
export const btnOutlineDanger =
  "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200 bg-card px-3 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10";
/** ปุ่มไอคอนในคอลัมน์จัดการ (ใส่ title/aria-label บอกว่าทำอะไร) */
export const btnIcon =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";
export const btnIconDanger = `${btnIcon} hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10`;
export const btnIconWarn = `${btnIcon} hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-500/10 dark:hover:text-amber-400`;
/** ปุ่มไอคอนที่ยังกดไม่ได้ (เช่น ยังไม่มีไฟล์) */
export const btnIconDisabled = `${btnIcon} cursor-not-allowed opacity-40 hover:bg-card hover:text-muted-foreground`;

/** หัวตาราง */
export const theadRow =
  "border-b border-border bg-muted/40 text-2xs font-semibold uppercase tracking-wide text-muted-foreground";

/** สีป้ายประเภทคำขอ */
const TYPE_STYLE: Record<RequestType, string> = {
  WITHDRAW: "bg-sky-500/10 text-sky-700 ring-sky-500/20 dark:text-sky-300",
  BORROW: "bg-violet-500/10 text-violet-700 ring-violet-500/20 dark:text-violet-300",
  UPGRADE: "bg-amber-500/10 text-amber-700 ring-amber-500/20 dark:text-amber-300",
  RETURN: "bg-teal-500/10 text-teal-700 ring-teal-500/20 dark:text-teal-300",
  TRANSFER: "bg-slate-500/10 text-slate-700 ring-slate-500/20 dark:text-slate-300",
  REPAIR: "bg-rose-500/10 text-rose-700 ring-rose-500/20 dark:text-rose-300",
};

export function TypeBadge({ type }: { type: RequestType }) {
  return (
    <span
      className={`shrink-0 rounded-md px-2 py-0.5 text-2xs font-semibold ring-1 ring-inset ${TYPE_STYLE[type]}`}
    >
      {REQUEST_TYPE_LABEL[type]}
    </span>
  );
}

export function DocStatusPill({ doc, label }: { doc: DocStatus; label?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-medium ${DOC_STATUS_STYLE[doc]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label ?? DOC_STATUS_LABEL[doc]}
    </span>
  );
}

/** ขั้นตอนของใบ (แถบความคืบหน้า) */
export const STEPS = ["ส่งคำขอ", "IT ออกใบ", "เซ็นและอัปโหลด", "IT อนุมัติ"] as const;
/** ใบแจ้งซ่อม: ไม่มีเอกสาร */
const REPAIR_STEPS = ["แจ้งซ่อม", "IT รับเรื่อง", "ซ่อมเสร็จ"] as const;
const stepsOf = (r: DeviceRequest): readonly string[] =>
  r.request_type === "REPAIR" ? REPAIR_STEPS : STEPS;

/** ทำเสร็จกี่ขั้นแล้ว (ใบเก่าที่อนุมัติก่อนมีขั้นออกใบ นับว่าออกใบแล้ว) */
export const stepsDone = (r: DeviceRequest): number => {
  if (r.request_type === "REPAIR") return r.status === "APPROVED" ? 3 : r.repair_accepted_at ? 2 : 1;
  if (r.status === "APPROVED") return 4;
  if (r.has_signed) return 3;
  if (r.issued_at) return 2;
  return 1;
};

/** แถบขั้นตอน (ใบที่ยกเลิก/ไม่อนุมัติไม่ต้องแสดง) next = ข้อความใต้แถบ (ไม่ส่ง = ขั้นต่อไป) */
export function StepBar({ request, next }: { request: DeviceRequest; next?: React.ReactNode }) {
  const steps = stepsOf(request);
  const total = steps.length;
  const done = stepsDone(request);
  return (
    <div
      className="mt-2"
      role="img"
      aria-label={`ขั้นที่ ${Math.min(done + 1, total)} จาก ${total}: ${done >= total ? "เสร็จสิ้น" : steps[done]}`}
    >
      <div className="flex gap-1">
        {steps.map((step, i) => (
          <span
            key={step}
            title={step}
            className={`h-1.5 flex-1 rounded-full ${
              i < done ? "bg-emerald-500" : i === done ? "bg-primary/60" : "bg-muted"
            }`}
          />
        ))}
      </div>
      <span className="mt-1 block text-2xs text-muted-foreground">
        {next ?? (done >= total ? "ครบทุกขั้นตอน" : `ขั้นต่อไป: ${steps[done]}`)}
      </span>
    </div>
  );
}
