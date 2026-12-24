import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/layout/brand-logo";
import type { DeviceScan } from "@/lib/api";
import { DEVICE_STATUS_DOT, DEVICE_STATUS_LABEL } from "@/lib/constants";
import { ScanRepairButton } from "@/features/devices/scan-repair-button";

/* หน้าที่เปิดจากการสแกน QR บนเครื่อง (/d/รหัสทรัพย์สิน) เน้นใช้บนมือถือ ดูอย่างเดียว */

export function ScanShell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-background px-4 py-6">
      <div className="mx-auto w-full max-w-md space-y-4">
        <div className="flex items-center justify-center gap-2.5">
          <BrandLogo height={40} />
          <span className="text-sm font-semibold text-foreground">Chan M&amp;R Management</span>
        </div>
        {children}
      </div>
    </main>
  );
}

const card = "rounded-2xl border border-border bg-card p-5 shadow-card";
const button =
  "flex h-11 w-full items-center justify-center rounded-lg text-sm font-semibold transition-colors";

const repairButton = `${button} border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300`;

/** ยังไม่ได้ log in (หรือคนนอกที่เก็บเครื่องได้): ไม่แสดงข้อมูลเครื่อง */
export function ScanPublic({ code }: { code: string }) {
  return (
    <div className={card}>
      <p className="font-mono text-lg font-bold text-foreground">{code}</p>
      <p className="mt-2 text-sm text-foreground">
        อุปกรณ์นี้เป็นทรัพย์สินของ Chan M&amp;R
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        หากพบอุปกรณ์นี้ กรุณาติดต่อฝ่าย IT ของบริษัท
      </p>
      <div className="mt-5 border-t border-border pt-4">
        <p className="mb-2 text-xs text-muted-foreground">พนักงานบริษัท เข้าสู่ระบบเพื่อดูข้อมูลเครื่อง</p>
        <Link
          href={`/login?next=${encodeURIComponent(`/d/${code}`)}`}
          className={`${button} bg-[#06C755] text-white hover:opacity-90`}
        >
          เข้าสู่ระบบ
        </Link>
      </div>
    </div>
  );
}

export function ScanNotFound({ code }: { code: string }) {
  return (
    <div className={card}>
      <p className="font-mono text-lg font-bold text-foreground">{code}</p>
      <p className="mt-2 text-sm text-foreground">ไม่พบอุปกรณ์รหัสนี้ในระบบ</p>
      <p className="mt-1 text-xs text-muted-foreground">
        อาจถูกลบออกจากระบบแล้ว หรือสติกเกอร์ไม่ตรงกับข้อมูล กรุณาแจ้งฝ่าย IT
      </p>
      <Link href="/" className={`${button} mt-5 border border-border text-foreground hover:bg-muted`}>
        ไปหน้าหลัก
      </Link>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === "") return null;
  return (
    <div className="flex justify-between gap-4 border-b border-border/60 py-2 text-[13px] last:border-0">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 break-words text-right font-medium text-foreground">{children}</span>
    </div>
  );
}

export function ScanDevice({ scan }: { scan: DeviceScan }) {
  const { device: d, holder, role, site } = scan;
  const specs = [d.cpu, d.ram, d.hdd, d.vga].filter(Boolean).join(" / ");
  const deviceLabel = [d.asset_code, d.device_name || d.device_type].filter(Boolean).join(" · ");
  const expired = d.warranty_expiry && d.warranty_expiry < new Date().toLocaleDateString("en-CA");

  return (
    <>
      <div className={card}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-xs font-semibold text-muted-foreground">{d.asset_code}</p>
            <h1 className="mt-0.5 break-words text-lg font-semibold text-foreground">
              {d.device_name || d.device_type}
            </h1>
          </div>
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className={`h-2.5 w-2.5 rounded-full ring-4 ${DEVICE_STATUS_DOT[d.status]}`} />
            {DEVICE_STATUS_LABEL[d.status]}
          </span>
        </div>
        {role === "holder" && (
          <p className="mt-3 rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            เครื่องนี้อยู่ในความดูแลของคุณ
          </p>
        )}
        <div className="mt-3">
          <Row label="ประเภท">{d.device_type}</Row>
          <Row label="ยี่ห้อ / รุ่น">{[d.brand, d.model].filter(Boolean).join(" ")}</Row>
          <Row label="Serial">{d.serial_number && <span className="font-mono">{d.serial_number}</span>}</Row>
          {role !== "other" && (
            <>
              <Row label="สเปค">{specs}</Row>
              <Row label="TeamViewer ID">
                {d.teamview_id && <span className="font-mono">{d.teamview_id}</span>}
              </Row>
              <Row label="หมดประกัน">
                {d.warranty_expiry && (
                  <span className={expired ? "text-rose-600 dark:text-rose-400" : undefined}>
                    {d.warranty_expiry}
                    {expired && " (หมดแล้ว)"}
                  </span>
                )}
              </Row>
            </>
          )}
        </div>
      </div>

      {role === "it" && (
        <div className={card}>
          <h2 className="text-sm font-semibold text-foreground">ผู้ถือเครื่อง</h2>
          {site ? (
            <div className="mt-2">
              <Row label="ไซต์งาน">{site.location}</Row>
              <Row label="จุดติดตั้ง">{site.spot}</Row>
              <Row label="วันที่ติดตั้ง">{site.assigned_at}</Row>
            </div>
          ) : holder ? (
            <div className="mt-2">
              <Row label="พนักงาน">
                {holder.employee_code} {holder.first_name} {holder.last_name}
              </Row>
              <Row label="แผนก">{holder.department}</Row>
              <Row label="วันที่เบิก">{holder.assigned_at}</Row>
              <Row label="กำหนดคืน (ยืม)">{holder.due_date}</Row>
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">ยังไม่มีผู้ถือ (เครื่องว่าง)</p>
          )}
        </div>
      )}

      {/* อยู่ที่ไซต์งาน: พนักงานทุกคนเห็นว่าติดตั้งอยู่ที่ไหน */}
      {site && role !== "it" && (
        <div className={card}>
          <h2 className="text-sm font-semibold text-foreground">ติดตั้งที่ไซต์งาน</h2>
          <div className="mt-2">
            <Row label="ไซต์งาน">{site.location}</Row>
            <Row label="จุดติดตั้ง">{site.spot}</Row>
          </div>
        </div>
      )}

      {role === "holder" && (
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <ScanRepairButton
              deviceId={d.id}
              deviceLabel={deviceLabel}
              role="holder"
              className={repairButton}
            />
          </div>
          <Link
            href={`/request?type=UPGRADE&device=${d.id}`}
            className={`${button} border border-border bg-card text-foreground hover:bg-muted`}
          >
            ขออัพเกรด
          </Link>
          <Link
            href={`/request?type=RETURN&device=${d.id}`}
            className={`${button} bg-primary text-primary-foreground hover:bg-primary/90`}
          >
            ขอคืน
          </Link>
        </div>
      )}

      {/* IT: แจ้งซ่อมเครื่องที่สแกนได้เลย (เครื่องที่มีคนถือ = ใบในชื่อคนถือ) */}
      {role === "it" && (
        <ScanRepairButton
          deviceId={d.id}
          deviceLabel={deviceLabel}
          role="it"
          holderName={holder ? `${holder.first_name} ${holder.last_name}` : null}
          siteName={site ? [site.location, site.spot].filter(Boolean).join(" · ") : null}
          className={repairButton}
        />
      )}

      {role === "other" && (
        <p className="text-center text-xs text-muted-foreground">
          อุปกรณ์ของบริษัท หากมีปัญหาหรือพบเครื่องนี้ กรุณาติดต่อฝ่าย IT
        </p>
      )}

      <Link href="/" className="block text-center text-xs text-muted-foreground underline">
        ไปหน้าหลักของระบบ
      </Link>
    </>
  );
}
