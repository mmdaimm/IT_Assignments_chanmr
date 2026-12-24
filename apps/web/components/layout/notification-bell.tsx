"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getNotifications, markNotificationsRead, type AppNotification } from "@/lib/api";
import { BellIcon } from "@/components/ui/icons";

/** ดึงแจ้งเตือนใหม่ทุกกี่ ms ขณะเปิดเว็บอยู่ (และตอนกลับมาที่แท็บ) */
const POLL_MS = 60_000;

/** "5 นาทีที่แล้ว" จาก "YYYY-MM-DD HH:mm" (เวลาไทย) */
const timeAgo = (at: string) => {
  const then = Date.parse(`${at.replace(" ", "T")}:00+07:00`);
  const mins = Math.max(0, Math.round((Date.now() - then) / 60_000));
  if (mins < 1) return "เมื่อสักครู่";
  if (mins < 60) return `${mins} นาทีที่แล้ว`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} ชั่วโมงที่แล้ว`;
  const days = Math.round(hours / 24);
  return days < 7 ? `${days} วันที่แล้ว` : at.slice(0, 10);
};

/** สีจุดตามชนิดแจ้งเตือน */
const tone = (kind: string) =>
  /REJECT|OVERDUE|REVOKED|REUPLOAD/.test(kind)
    ? "bg-rose-500"
    : /APPROVED|DONE|ISSUED|ACCEPTED/.test(kind)
      ? "bg-emerald-500"
      : /DUE_SOON|LOCATION_CLOSED/.test(kind)
        ? "bg-amber-500"
        : "bg-sky-500";

/**
 * กระดิ่งแจ้งเตือนมุมขวาบน: จำนวนที่ยังไม่อ่าน + รายการล่าสุด
 * กดรายการ = อ่านแล้ว และไปหน้าที่ต้องทำต่อ
 */
export function NotificationBell() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [failed, setFailed] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    getNotifications()
      .then((res) => {
        setItems(res.items);
        setUnread(res.unread);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);

  // โหลดตอนเปิดเว็บ เปลี่ยนหน้า ทุก 1 นาที และตอนกลับมาที่แท็บ
  useEffect(() => {
    load();
  }, [load, pathname]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, POLL_MS);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  // ปิดเมื่อกดนอกกล่องหรือกด Esc
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markRead = (ids?: number[]) => {
    setItems((list) => list.map((n) => (!ids || ids.includes(n.id) ? { ...n, is_read: true } : n)));
    setUnread((n) => (ids ? Math.max(0, n - ids.length) : 0));
    markNotificationsRead(ids).catch(load);
  };

  const openItem = (n: AppNotification) => {
    if (!n.is_read) markRead([n.id]);
    setOpen(false);
    if (n.link) router.push(n.link);
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
        aria-label={unread > 0 ? `แจ้งเตือน ${unread} รายการที่ยังไม่อ่าน` : "แจ้งเตือน"}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-border/80 bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <BellIcon size={16} />
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-card">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border bg-card shadow-dropdown">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <span className="text-sm font-semibold text-foreground">
              แจ้งเตือน
              {unread > 0 && (
                <span className="ml-1.5 rounded-full bg-rose-500/10 px-1.5 py-0.5 text-2xs font-semibold text-rose-600 dark:text-rose-400">
                  ใหม่ {unread}
                </span>
              )}
            </span>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => markRead()}
                className="text-xs font-medium text-primary hover:underline"
              >
                อ่านทั้งหมดแล้ว
              </button>
            )}
          </div>
          <div className="max-h-[26rem] overflow-y-auto">
            {failed && items.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted-foreground">
                โหลดแจ้งเตือนไม่สำเร็จ ลองใหม่อีกครั้ง
              </p>
            ) : items.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <BellIcon size={26} className="mx-auto text-muted-foreground/40" />
                <p className="mt-2 text-xs text-muted-foreground">ยังไม่มีแจ้งเตือน</p>
              </div>
            ) : (
              <ul className="divide-y divide-border/70">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => openItem(n)}
                      className={`flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 ${
                        n.is_read ? "" : "bg-primary/[0.04]"
                      }`}
                    >
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          n.is_read ? "bg-transparent" : tone(n.kind)
                        }`}
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block text-xs leading-snug ${
                            n.is_read ? "text-muted-foreground" : "font-semibold text-foreground"
                          }`}
                        >
                          {n.title}
                        </span>
                        {n.body && (
                          <span className="mt-0.5 block truncate text-2xs text-muted-foreground">
                            {n.body}
                          </span>
                        )}
                        <span className="mt-0.5 block text-2xs text-muted-foreground/80">
                          {timeAgo(n.created_at)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
