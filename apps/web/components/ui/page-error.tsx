"use client";

/**
 * หน้าแสดงเมื่อโหลดข้อมูลของหน้าไม่สำเร็จ ใช้ใน error.tsx ของทุกหน้า
 * ไม่แสดง error.message: ใน production Next.js ซ่อนรายละเอียดของ error ฝั่ง server ไว้อยู่แล้ว
 */
export function PageError({
  title = "โหลดข้อมูลไม่สำเร็จ",
  retry,
}: {
  title?: string;
  retry: () => void;
}) {
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-xs text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-rose-600 dark:text-rose-400">
        กรุณาตรวจสอบว่า API และฐานข้อมูลทำงานอยู่ แล้วลองใหม่อีกครั้ง
      </p>
      <button
        type="button"
        onClick={retry}
        className="mt-4 rounded-lg bg-rose-600 px-3.5 py-2 font-medium text-white hover:bg-rose-700"
      >
        ลองใหม่อีกครั้ง
      </button>
    </div>
  );
}
