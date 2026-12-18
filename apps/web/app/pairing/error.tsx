"use client";

import { PageError } from "@/components/ui/page-error";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <PageError title="โหลดหน้าจับคู่อุปกรณ์ไม่สำเร็จ" retry={retry} />;
}
