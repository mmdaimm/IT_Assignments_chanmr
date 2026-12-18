import type { ReactNode } from "react";
import { BrandLogo } from "@/components/layout/brand-logo";

/** กรอบหน้า log in / สมัคร (ไม่มี sidebar) */
export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <BrandLogo height={80} />
          <p className="text-[15px] font-semibold tracking-tight text-foreground">
            Chan M&amp;R Management
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
          <h1 className="text-base font-semibold text-foreground">{title}</h1>
          {subtitle && (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{subtitle}</p>
          )}
          <div className="mt-5">{children}</div>
        </div>
      </div>
    </main>
  );
}

/** ปุ่มไปหน้า log in ของ LINE (ต้องเป็นลิงก์ทั้งหน้า ไม่ใช่ fetch) */
export function LineLoginButton({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#06C755] text-sm font-semibold text-white transition-opacity hover:opacity-90"
    >
      <ChatBubbleIcon />
      {label}
    </a>
  );
}

function ChatBubbleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 3C6.48 3 2 6.58 2 11c0 3.95 3.55 7.24 8.35 7.89.33.07.77.22.88.5.1.25.07.65.03.9l-.14.86c-.04.25-.2 1 .88.54 1.08-.45 5.8-3.42 7.92-5.85C21.36 14.24 22 12.7 22 11c0-4.42-4.48-8-10-8Z" />
    </svg>
  );
}

/** กล่องข้อความแจ้งเตือนในหน้า log in */
export function AuthNotice({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200"
    >
      {children}
    </p>
  );
}
