import type { ProfileDevice } from "@/lib/api";

/**
 * ป้ายใบขอคืนที่ยังไม่จบของเครื่องที่ถืออยู่: รออนุมัติ (ฟ้า) / อนุมัติแล้วรอ IT บันทึกคืน (เหลือง)
 * ไม่มีใบขอคืนค้าง = ไม่แสดงอะไร
 */
export function ReturnBadge({
  device: d,
  className = "",
}: {
  device: Pick<ProfileDevice, "open_return_no" | "open_return_status">;
  className?: string;
}) {
  if (!d.open_return_no) return null;
  const approved = d.open_return_status === "APPROVED";
  return (
    <span
      title={`ใบขอคืน ${d.open_return_no}`}
      className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ${
        approved
          ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
          : "bg-sky-500/10 text-sky-700 dark:text-sky-300"
      } ${className}`}
    >
      {approved ? "รอ IT บันทึกคืน" : "ขอคืนแล้ว รออนุมัติ"}
    </span>
  );
}
