"use client";

import { PageError } from "../components/page-error";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <PageError title="โหลดหน้าตั้งค่าไม่สำเร็จ" retry={retry} />;
}
