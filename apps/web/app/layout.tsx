import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import DashboardShell from "@/components/layout/dashboard-shell";
import { THEME_KEY } from "@/lib/theme";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Chan M&R Management",
  description: "ระบบจัดการอุปกรณ์ IT ของ Chan MR Group",
};

// ใส่ class dark ก่อนหน้าเว็บวาดครั้งแรก ไม่ให้จอขาวแวบตอนเปิดหน้าในโหมดมืด
// (สคริปต์คงที่ ไม่มีค่าจากผู้ใช้) อ่าน localStorage ไม่ได้ เช่นโหมดส่วนตัวบางแบบ = ใช้โหมดสว่าง
const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="th"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        {/*
          DashboardShell อ่าน URL ด้วย usePathname() หน้าที่มี dynamic param (เช่น /request/[id])
          จึงรู้ URL ตอน request เท่านั้น ต้องอยู่ใน Suspense (หน้าอื่นที่เป็น static ไม่ได้รับผล)
        */}
        <Suspense
          fallback={<p className="p-6 text-sm text-muted-foreground">กำลังโหลด...</p>}
        >
          <DashboardShell>{children}</DashboardShell>
        </Suspense>
      </body>
    </html>
  );
}
