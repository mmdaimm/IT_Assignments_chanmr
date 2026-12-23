/** ป้ายสถานะในตาราง: จุดสีพร้อมข้อความ (tone = คลาสสีพื้นและตัวอักษร เช่น DEVICE_STATUS_BADGE) */
export function StatusBadge({ label, tone }: { label: string; tone: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium ${tone}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}
