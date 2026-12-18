"use client";

import { useId, useMemo, useSyncExternalStore, type ReactNode } from "react";
import DOMPurify from "dompurify";
import { XIcon, type IconProps } from "@/components/ui/icons";
import { useModalBehavior } from "@/components/ui/management-views";

/* ========================================================================== */
/* หน้าต่างแสดงรายละเอียด: ใช้ร่วมกันทุกหน้า (พนักงาน / อุปกรณ์ / การจับคู่)   */
/* ========================================================================== */

type Accent = "indigo" | "cyan" | "emerald";

const ACCENTS: Record<Accent, { banner: string; avatar: string }> = {
  indigo: {
    banner:
      "from-indigo-500/15 via-violet-500/10 to-transparent dark:from-indigo-500/25 dark:via-violet-500/10",
    avatar: "from-indigo-500 to-violet-500",
  },
  cyan: {
    banner:
      "from-cyan-500/15 via-sky-500/10 to-transparent dark:from-cyan-500/25 dark:via-sky-500/10",
    avatar: "from-cyan-500 to-sky-600",
  },
  emerald: {
    banner:
      "from-emerald-500/15 via-teal-500/10 to-transparent dark:from-emerald-500/25 dark:via-teal-500/10",
    avatar: "from-emerald-500 to-teal-600",
  },
};

export type DetailField = {
  label: string;
  value: ReactNode;
  icon?: React.FC<IconProps>;
  /** กินเต็มแถว (เช่น อีเมลยาว ๆ) */
  wide?: boolean;
};

export type DetailSection = {
  title: string;
  fields?: DetailField[];
  /** เนื้อหาอิสระแทน fields เช่น รายการอุปกรณ์ หรือหมายเหตุ */
  content?: ReactNode;
};

export function DetailDialog({
  accent = "indigo",
  avatar,
  title,
  subtitle,
  status,
  sections,
  footer,
  onClose,
}: {
  accent?: Accent;
  /** ตัวอักษรย่อ หรือไอคอน ในวงกลมด้านซ้ายบน */
  avatar: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  status?: { label: string; dot: string };
  sections: DetailSection[];
  /** ปุ่มเพิ่มเติมด้านล่าง เช่น แก้ไข */
  footer?: ReactNode;
  onClose: () => void;
}) {
  const a = ACCENTS[accent];
  const titleId = useId();
  useModalBehavior(onClose);

  return (
    <div
      className="animate-overlay-in fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in flex max-h-[calc(100vh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
      >
        {/* ส่วนหัว */}
        <div className={`relative bg-gradient-to-br ${a.banner} px-6 pb-5 pt-6`}>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-card/80 hover:text-foreground"
            aria-label="ปิดหน้าต่าง"
          >
            <XIcon size={18} />
          </button>
          <div className="flex items-center gap-4 pr-8">
            <div
              className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${a.avatar} text-2xl font-semibold text-white shadow-lg ring-4 ring-card`}
            >
              {avatar}
            </div>
            <div className="min-w-0 flex-1">
              <h2
                id={titleId}
                className="truncate text-xl font-semibold tracking-tight text-foreground"
              >
                {title}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {subtitle && (
                  <span className="truncate text-sm text-muted-foreground">
                    {subtitle}
                  </span>
                )}
                {status && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs font-medium text-foreground shadow-card ring-1 ring-border">
                    <span className={`h-2 w-2 rounded-full ${status.dot}`} />
                    {status.label}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* เนื้อหา */}
        <div className="space-y-6 overflow-y-auto border-t border-border px-6 py-5">
          {sections.map((s) => (
            <section key={s.title}>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {s.title}
              </h3>
              {s.fields && (
                <dl className="grid gap-3 sm:grid-cols-2">
                  {s.fields.map((f) => (
                    <div
                      key={f.label}
                      className={`flex gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3 ${
                        f.wide ? "sm:col-span-2" : ""
                      }`}
                    >
                      {f.icon && (
                        <f.icon
                          size={16}
                          className="mt-0.5 shrink-0 text-muted-foreground"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <dt className="text-xs text-muted-foreground">{f.label}</dt>
                        <dd className="mt-0.5 break-words text-sm font-medium text-foreground">
                          {isEmpty(f.value) ? (
                            <span className="font-normal text-muted-foreground">-</span>
                          ) : (
                            f.value
                          )}
                        </dd>
                      </div>
                    </div>
                  ))}
                </dl>
              )}
              {s.content}
            </section>
          ))}
        </div>

        {/* ปุ่มด้านล่าง */}
        <div className="flex justify-end gap-2 border-t border-border bg-muted/30 px-6 py-4">
          {footer}
          <button
            type="button"
            onClick={onClose}
            autoFocus
            className="h-10 rounded-xl border border-border bg-card px-5 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
          >
            ปิด
          </button>
        </div>
      </div>
    </div>
  );
}

const isEmpty = (v: ReactNode) =>
  v === null || v === undefined || v === false || (typeof v === "string" && !v.trim());

/** ช่องว่างใน section ที่ไม่มีข้อมูล */
export function DetailEmpty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

// true เฉพาะใน browser (ตอน render ฝั่ง server และตอน hydrate เป็น false)
const noopSubscribe = () => () => {};
const useIsBrowser = () =>
  useSyncExternalStore(noopSubscribe, () => true, () => false);

/**
 * แสดง HTML จาก TinyMCE (เช่น notes ของอุปกรณ์)
 * ต้องผ่าน DOMPurify ทุกครั้ง: เนื้อหามาจากผู้ใช้ อาจมี script แฝงมา
 * DOMPurify ใช้ได้แค่ใน browser (ต้องมี DOM) ฝั่ง server จึงยังไม่แสดงอะไร
 * แล้วค่อยใส่เนื้อหาหลังหน้าโหลดเสร็จ (ไม่ทำให้ HTML server/browser ไม่ตรงกัน)
 */
export function RichContent({ html }: { html: string }) {
  const isBrowser = useIsBrowser();
  const clean = useMemo(
    () => (isBrowser ? DOMPurify.sanitize(html) : ""),
    [html, isBrowser],
  );
  return (
    <div
      className="rich-content rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-foreground"
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  );
}
