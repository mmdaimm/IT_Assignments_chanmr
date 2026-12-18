"use client";

import dynamic from "next/dynamic";

// TinyMCE อ่าน window ตอน import จึงต้องโหลดเฉพาะฝั่ง browser
export const RichTextEditor = dynamic(() => import("@/components/ui/tiny-editor"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[300px] items-center justify-center text-xs text-muted-foreground">
      กำลังโหลดตัวแก้ไขข้อความ...
    </div>
  ),
});
