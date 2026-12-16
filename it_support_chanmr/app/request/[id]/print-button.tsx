"use client";

/** เปิดหน้าต่างพิมพ์ของเบราว์เซอร์ เลือก "บันทึกเป็น PDF" ได้จากหน้าต่างนั้น */
export function PrintButton({ label = "พิมพ์" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="h-10 rounded-lg bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
    >
      {label} / บันทึกเป็น PDF
    </button>
  );
}
