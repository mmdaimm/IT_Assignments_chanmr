import { BORROW_BADGE, borrowDue } from "@/lib/constants";

/**
 * ป้ายการยืมที่ยังไม่คืน เช่น "ยืม · คืน 2027-01-15" (ฟ้า) / "เกินกำหนดคืน 3 วัน" (แดง)
 * ไม่ใช่การยืมหรือคืนแล้ว = ไม่แสดงอะไร
 */
export function BorrowBadge({
  dueDate,
  returnedAt = null,
  className = "",
}: {
  dueDate: string | null | undefined;
  returnedAt?: string | null;
  className?: string;
}) {
  const due = borrowDue(dueDate, returnedAt);
  if (!due) return null;
  return (
    <span
      className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ${
        due.overdue ? BORROW_BADGE.overdue : BORROW_BADGE.ok
      } ${className}`}
    >
      {due.overdue ? due.label : `ยืม · ${due.label}`}
    </span>
  );
}
