"use client";

import { PageError } from "../components/page-error";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <PageError title="โหลดรายการจับคู่อุปกรณ์ไม่สำเร็จ" retry={retry} />;
}
