"use client";
import { NotificationBell } from "@/components/layout/notification-bell";
import Link from "next/link";
// ปิดระบบ log in อยู่: ไม่ดึงข้อมูลผู้ใช้ และไม่แสดงเมนูผู้ใช้มุมขวาบน
import { AUTH_ENABLED } from "@/lib/auth-flag";
import { usePathname, useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import {
  ActivityIcon,
  ChevronDownIcon,
  ClipboardCheckIcon,
  FilePlusIcon,
  ChevronRightIcon,
  HomeIcon,
  IconProps,
  LaptopIcon,
  LayoutDashboardIcon,
  Link2Icon,
  MoonIcon,
  PanelLeftIcon,
  SettingsIcon,
  SunIcon,
  UserIcon,
  UsersIcon,
  XIcon,
} from "@/components/ui/icons";
import { SIDEBAR_SECTIONS } from "@/components/layout/navigation";
import { BrandLogo } from "@/components/layout/brand-logo";
import {
  CURRENT_USER_CHANGED,
  getCurrentUser,
  logout,
  type CurrentUser,
} from "@/lib/api";

// หน้าที่ไม่ต้องมี sidebar/header (ยังไม่ log in)
const BARE_PATHS = ["/login", "/register", "/setup"];


const ICON_MAP: Record<string, React.FC<IconProps>> = {
  home: HomeIcon,
  laptop: LaptopIcon,
  users: UsersIcon,
  "link-2": Link2Icon,
  settings: SettingsIcon,
  user: UserIcon,
  "file-plus": FilePlusIcon,
  "clipboard-check": ClipboardCheckIcon,
  activity: ActivityIcon,
};

const NAV_HREF: Record<string, string> = {
  home: "/",
  "device-pairing": "/pairing",
  devices: "/devices",
  employees: "/employees",
  settings: "/setting",
  // เข้าได้ทั้งจาก sidebar และจากชื่อในเมนูผู้ใช้มุมขวาบน
  profile: "/profile",
  request: "/request",
  "handle-request": "/handle-request",
  activity: "/activity",
};

function renderIcon(key: string, className = "", size = 16) {
  const Icon = ICON_MAP[key] ?? LayoutDashboardIcon;
  return <Icon size={size} className={className} />;
}

const PAGE_HEADINGS: Record<string, { title: string; breadcrumb: string }> = {
  home: {
    title: "รายการอุปกรณ์ที่จับคู่กับพนักงาน",
    breadcrumb: "ข้อมูลอุปกรณ์ที่จับคู่กับพนักงาน",
  },
  devices: {
    title: "รายชื่ออุปกรณ์",
    breadcrumb: "รายชื่ออุปกรณ์",
  },
  employees: {
    title: "รายชื่อพนักงาน",
    breadcrumb: "รายชื่อพนักงาน",
  },
  "device-pairing": {
    title: "จับคู่อุปกรณ์",
    breadcrumb: "จับคู่อุปกรณ์",
  },
  settings: {
    title: "Setting",
    breadcrumb: "Setting",
  },
  profile: {
    title: "ข้อมูลส่วนตัว",
    breadcrumb: "ข้อมูลส่วนตัว",
  },
  request: {
    title: "ขอเบิกอุปกรณ์",
    breadcrumb: "ขอเบิกอุปกรณ์",
  },
  "handle-request": {
    title: "จัดการใบขออุปกรณ์",
    breadcrumb: "จัดการใบขออุปกรณ์",
  },
  activity: {
    title: "บันทึกการใช้งาน",
    breadcrumb: "บันทึกการใช้งาน",
  },
};

export default function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [user, setUser] = useState<CurrentUser | null>(null);
  // หน้าสแกน QR และหน้าพิมพ์สติกเกอร์: ไม่มีเมนู (หน้าสแกนเปิดได้โดยไม่ต้อง log in)
  const isBare =
    BARE_PATHS.includes(pathname) || pathname.startsWith("/d/") || pathname === "/devices/labels";

  // ข้อมูลผู้ใช้ที่ log in อยู่ สำหรับแสดงมุมขวาบน
  useEffect(() => {
    if (isBare || !AUTH_ENABLED) return;
    let active = true;
    const load = () =>
      getCurrentUser().then((u) => {
        if (!active) return;
        // cookie หมดอายุ/ถูกยกเลิก: กลับไปหน้า log in
        if (!u) window.location.replace("/login");
        else setUser(u);
      });
    load();
    // หน้าข้อมูลส่วนตัวแก้ชื่อแล้ว: โหลดชื่อใหม่
    window.addEventListener(CURRENT_USER_CHANGED, load);
    return () => {
      active = false;
      window.removeEventListener(CURRENT_USER_CHANGED, load);
    };
  }, [isBare]);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    await logout().catch(() => undefined);
    window.location.replace("/login");
  };
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [darkMode]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setUserMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleToggleSidebar = () => {
    if (window.innerWidth < 1024) {
      setMobileMenuOpen((prev) => !prev);
    } else {
      setSidebarOpen((prev) => !prev);
    }
  };

  const activeNav =
    Object.entries(NAV_HREF).find(([, href]) =>
      href === "/" ? pathname === "/" : pathname.startsWith(href),
    )?.[0] ?? "home";

  const currentHeading = PAGE_HEADINGS[activeNav] ?? PAGE_HEADINGS.home;
  if (isBare) return <>{children}</>;

  const displayName = user ? user.first_name : "";
  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* barด้านข้าง */}
      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[252px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-all duration-200 lg:sticky lg:top-0 lg:h-screen ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        } ${
          sidebarOpen
            ? "lg:translate-x-0 lg:w-[252px]"
            : "lg:-translate-x-full lg:w-0 lg:overflow-hidden lg:border-r-0"
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-[68px] shrink-0 items-center justify-between border-b border-sidebar-border px-3">
          <BrandLogo />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted lg:hidden"
            aria-label="Close sidebar"
          >
            <XIcon size={16} />
          </button>
        </div>

        {/* Scrollable Nav */}
        <div className="scrollbar-thin flex-1 overflow-y-auto">
          <nav aria-label="Main navigation" className="space-y-6 px-3 py-4">
            {SIDEBAR_SECTIONS.map((section) => (
              <div key={section.title}>
                <p className="mb-1.5 px-3 text-2xs font-semibold uppercase tracking-widest text-muted-foreground">
                  {section.title}
                </p>
                <ul className="space-y-0.5">
                  {section.items
                    // ซ่อนเมนูที่ต้องเป็นแผนก IT (ปิดระบบ log in อยู่ = แสดงทุกเมนู)
                    .filter((item) => !item.manageOnly || !AUTH_ENABLED || user?.can_manage)
                    .map((item) => {
                    const isActive = activeNav === item.id;
                    return (
                      <li key={item.id}>
                        <Link
                          href={NAV_HREF[item.id] ?? "/"}
                          onClick={() => {
                            setMobileMenuOpen(false);
                            router.refresh();
                          }}
                          aria-current={isActive ? "page" : undefined}
                          className={`flex w-full items-center gap-2.5 rounded-md px-3 py-[7px] text-left text-[13px] font-medium transition-colors ${
                            isActive
                              ? "bg-primary/10 text-primary"
                              : "text-sidebar-foreground hover:bg-muted/70 hover:text-foreground"
                          }`}
                        >
                          {renderIcon(
                            item.iconKey,
                            isActive ? "text-primary" : "text-muted-foreground",
                            16,
                          )}
                          <span className="flex-1 truncate">{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      </aside>

      {/* navbar ด้านบน */}
      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-4 border-b border-border/80 bg-card/95 px-4 backdrop-blur lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleToggleSidebar}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Toggle sidebar"
            >
              <PanelLeftIcon size={17} />
            </button>
            <span className="text-[15px] font-semibold tracking-tight text-foreground">
              Chan M&amp;R Management
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-border/80 bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Toggle dark mode"
            >
              {darkMode ? <SunIcon size={16} /> : <MoonIcon size={16} />}
            </button>
            {AUTH_ENABLED && user && <NotificationBell />}
            {AUTH_ENABLED && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-2.5 rounded-full border border-border/80 bg-background py-1 pl-1.5 pr-3 transition-colors hover:bg-muted/60"
              >
                {user?.line_picture_url ? (
                  // รูปโปรไฟล์จาก LINE (โดเมนภายนอก)
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.line_picture_url}
                    alt=""
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/85 text-xs font-semibold text-white">
                    {displayName.slice(0, 1)}
                  </span>
                )}
                <span className="text-xs font-medium text-foreground">
                  {displayName}
                </span>
                <ChevronDownIcon size={14} className="text-muted-foreground" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-border bg-card p-1.5 shadow-dropdown">
                  {/* กดชื่อเพื่อไปหน้าข้อมูลส่วนตัว */}
                  <Link
                    href="/profile"
                    onClick={() => setUserMenuOpen(false)}
                    className="group flex items-center justify-between gap-2 rounded-lg border-b border-border px-2.5 py-2 transition-colors hover:bg-muted"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold text-foreground group-hover:text-primary">
                        {user ? `${user.first_name} ${user.last_name}` : ""}
                      </span>
                      <span className="block truncate text-2xs text-muted-foreground">
                        {[user?.employee_code, user?.department].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <ChevronRightIcon size={14} className="shrink-0 text-muted-foreground" />
                  </Link>
                  <Link
                    href="/setting"
                    onClick={() => setUserMenuOpen(false)}
                    className="mt-0.5 block w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-muted"
                  >
                    ตั้งค่าระบบ
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-0.5 w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                  >
                    ออกจากระบบ
                  </button>
                </div>
              )}
            </div>
            )}
          </div>
        </header>

        {/* Scrollable Main Content */}
        <main className="flex flex-1 flex-col justify-between overflow-y-auto p-4 lg:p-6">
          <div
            className="mx-auto w-full max-w-[1440px] space-y-5"
            key={pathname}
          >
            {/* ส่วนหัวข้อหน้าและ Breadcrumb จาก PAGE_HEADINGS */}
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <h1 className="text-lg font-bold tracking-tight text-foreground">
                {currentHeading.title}
              </h1>
              <nav
                aria-label="Breadcrumb"
                className="text-xs text-muted-foreground"
              >
                <span>หน้าหลัก</span>
                <span className="mx-1.5">/</span>
                <span className="font-medium text-foreground">
                  {currentHeading.breadcrumb}
                </span>
              </nav>
            </div>
            {children}
          </div>

          {/* Footer */}
          <footer className="mx-auto mt-8 flex w-full max-w-[1440px] flex-col items-center justify-between gap-2 border-t border-border pt-4 text-xs text-muted-foreground sm:flex-row">
            <p>Copyrights © All Rights Reserved by Chan M&amp;R Management.</p>
            <p className="text-destructive">
              ** ควรใช้ Google Chrome
              ในการเปิดใช้งานเพื่อให้ระบบทำงานได้อย่างเต็มประสิทธิภาพ
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}
