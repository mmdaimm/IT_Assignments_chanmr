"use client";

export default function PairingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-xs text-rose-800">
      <p className="font-semibold">เกิดข้อผิดพลาดในการโหลดหน้าจับคู่อุปกรณ์</p>
      <p className="mt-1 text-rose-600">{error.message}</p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded-lg bg-rose-600 px-3.5 py-2 font-medium text-white hover:bg-rose-700"
      >
        ลองใหม่อีกครั้ง
      </button>
    </div>
  );
}
