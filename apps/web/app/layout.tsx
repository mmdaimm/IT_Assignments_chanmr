import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import DashboardShell from "@/components/layout/dashboard-shell";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "DropX Admin — Dashboard",
  description:
    "Modern multi-department admin dashboard template built with Next.js and Tailwind CSS.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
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
