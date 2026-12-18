"use client";

import { PageError } from "@/components/ui/page-error";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <PageError title="โหลดบันทึกการใช้งานไม่สำเร็จ" retry={retry} />;
}
