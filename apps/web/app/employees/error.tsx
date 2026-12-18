"use client";

import { PageError } from "@/components/ui/page-error";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <PageError title="โหลดรายชื่อพนักงานไม่สำเร็จ" retry={retry} />;
}
