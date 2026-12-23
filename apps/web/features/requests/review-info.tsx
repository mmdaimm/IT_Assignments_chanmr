import type { DeviceRequest } from "@/lib/api";
import { formatDate } from "@/features/requests/format";

/** ใบเก่าที่ IT ปิดโดยยกเว้นเอกสาร: ใคร/เมื่อไร และเหตุผล */
export function DocsWaivedInfo({ request: r }: { request: DeviceRequest }) {
  if (!r.docs_waived_at) return null;
  return (
    <span className="mt-1 block max-w-56 text-2xs leading-snug text-muted-foreground">
      ปิดใบ
      {r.docs_waived_by_name && `โดย ${r.docs_waived_by_name}`} · {formatDate(r.docs_waived_at)}
      {r.docs_waived_note && (
        <span className="block text-foreground/80">เหตุผล: {r.docs_waived_note}</span>
      )}
    </span>
  );
}

/** ใคร/เมื่อไรที่ดำเนินการ และเหตุผล (ใช้ร่วมกับหน้าใบขอเบิกของฉัน) */
export function ReviewInfo({ request: r }: { request: DeviceRequest }) {
  // รออนุมัติ: ยังไม่มีใครดำเนินการ (วันที่แนบเอกสารแสดงที่ช่องสถานะเอกสาร)
  if (r.status === "PENDING") return null;
  const by =
    r.status === "CANCELLED" && !r.reviewed_by_name
      ? "ผู้ขอยกเลิกเอง"
      : r.reviewed_by_name
        ? `โดย ${r.reviewed_by_name}`
        : null;
  const when = r.reviewed_at ?? r.cancelled_at;
  return (
    <span className="mt-1 block text-2xs leading-snug text-muted-foreground">
      {r.self_approved && (
        <span className="mb-0.5 block w-fit rounded bg-amber-500/10 px-1.5 py-0.5 font-medium text-amber-700 dark:text-amber-300">
          อนุมัติโดยผู้ขอเอง
        </span>
      )}
      {r.recipient_approved && (
        <span className="mb-0.5 block w-fit rounded bg-amber-500/10 px-1.5 py-0.5 font-medium text-amber-700 dark:text-amber-300">
          อนุมัติโดยผู้รับโอนเอง
        </span>
      )}
      {[by, when && formatDate(when)].filter(Boolean).join(" · ")}
      {r.review_note && (
        <span className="mt-0.5 block text-foreground/80">
          {r.request_type === "REPAIR" && r.status === "APPROVED" ? "ผลการซ่อม" : "เหตุผล"}: {r.review_note}
        </span>
      )}
    </span>
  );
}
