"use client";

import { PageError } from "../components/page-error";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <PageError title="โหลดรายชื่ออุปกรณ์ไม่สำเร็จ" retry={retry} />;
}
