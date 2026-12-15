"use client";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="p-6">
      <p className="mb-4">โหลดข้อมูลไม่สำเร็จ กรุณาตรวจสอบว่า API ทำงานอยู่</p>
      <button onClick={reset} className="rounded border px-3 py-1">
        ลองใหม่
      </button>
    </main>
  );
}
