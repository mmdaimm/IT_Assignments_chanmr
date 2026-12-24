"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getDevices, getSettings, type Device, type SettingOption } from "@/lib/api";
import { hasSpecs } from "@/lib/constants";
import { deviceQrText, isLocalOrigin, qrPath, scanUrl } from "@/lib/qr";
import { errorMessage } from "@/lib/utils";

/** id ของเครื่องที่จะพิมพ์ ส่งจากหน้ารายชื่ออุปกรณ์ (เปิดแท็บใหม่จึงใช้ localStorage) */
export const LABEL_IDS_KEY = "mrm-label-ids";

// A4 สติกเกอร์ 5 × 3 ซม. 3 คอลัมน์ × 9 แถว (ขอบกระดาษ 15 × 13.5 มม.)
const PER_PAGE = 27;

/**
 * text = รายละเอียดเครื่องอยู่ใน QR สแกนแล้วอ่านได้ทันที ไม่ต้องมีเว็บ (ข้อมูล ณ วันพิมพ์)
 * link = QR เป็นลิงก์ไปหน้าเครื่องในเว็บ (ข้อมูลล่าสุด แยกสิทธิ์ตามคนสแกน) ใช้เมื่อมีโดเมนจริงแล้ว
 */
type LabelMode = "text" | "link";

function Label({ code, qrText }: { code: string; qrText: string }) {
  const { d, size } = qrPath(qrText);
  return (
    <div className="flex h-[30mm] w-[50mm] items-center gap-[1.5mm] overflow-hidden border border-dashed border-slate-300 px-[1mm] text-slate-900">
      <svg
        viewBox={`-2 -2 ${size + 4} ${size + 4}`}
        className="h-[28mm] w-[28mm] shrink-0"
        shapeRendering="crispEdges"
        role="img"
        aria-label={`QR ${code}`}
      >
        <rect x={-2} y={-2} width={size + 4} height={size + 4} fill="#fff" />
        <path d={d} fill="#000" />
      </svg>
      <p className="min-w-0 break-all font-mono text-[9pt] font-bold leading-tight">{code}</p>
    </div>
  );
}

/** siteUrl = ที่อยู่เว็บจริงจาก PUBLIC_URL (null = ใช้ที่อยู่ที่เปิดหน้านี้) */
export function QrLabels({ siteUrl }: { siteUrl: string | null }) {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [settings, setSettings] = useState<SettingOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [mode, setMode] = useState<LabelMode>("link");
  // ดวงแรกที่พิมพ์บนแผ่นแรก (ใช้แผ่นที่ลอกสติกเกอร์ไปแล้วบางดวงต่อได้)
  const [start, setStart] = useState(1);

  useEffect(() => {
    let ids: number[] = [];
    try {
      ids = JSON.parse(localStorage.getItem(LABEL_IDS_KEY) ?? "[]");
    } catch {
      // ค่าเสีย = ไม่มีรายการ
    }
    const wanted = new Set(ids);
    Promise.all([getDevices(), getSettings()]).then(
      ([all, options]) => {
        setOrigin(siteUrl ?? window.location.origin);
        setSettings(options);
        setDevices(all.filter((d) => wanted.has(d.id) && d.asset_code));
      },
      (err) => setError(errorMessage(err, "โหลดรายการอุปกรณ์ไม่สำเร็จ")),
    );
  }, [siteUrl]);

  const labels = (devices ?? []).map((device) => {
    const code = device.asset_code ?? "";
    if (mode === "link") return { device, code, qrText: scanUrl(origin, code), omitted: [] };
    const { text, omitted } = deviceQrText(device, hasSpecs(settings, device.device_type));
    return { device, code, qrText: text, omitted };
  });
  const cut = labels.filter((l) => l.omitted.length > 0);
  // ช่องว่างก่อนดวงแรก แล้วตัดเป็นแผ่นละ PER_PAGE ช่อง
  const slots: ((typeof labels)[number] | null)[] = labels.length ? [...Array(start - 1).fill(null), ...labels] : [];
  const pages: (typeof slots)[] = [];
  for (let i = 0; i < slots.length; i += PER_PAGE) pages.push(slots.slice(i, i + PER_PAGE));

  return (
    <div className="min-h-screen bg-muted/40 p-4 print:bg-white print:p-0">
      <div className="mx-auto mb-4 max-w-[210mm] space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold text-foreground">พิมพ์สติกเกอร์ QR</h1>
            <p className="text-xs text-muted-foreground">
              {devices
                ? `${devices.length.toLocaleString()} ดวง · ${pages.length} แผ่น A4 (ดวงละ 5 × 3 ซม. แผ่นละ ${PER_PAGE} ดวง)`
                : "กำลังโหลด..."}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/devices"
              className="inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 text-xs font-medium text-foreground hover:bg-muted"
            >
              กลับ
            </Link>
            <button
              type="button"
              disabled={!devices || devices.length === 0}
              onClick={() => window.print()}
              className="inline-flex h-10 items-center rounded-lg bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              พิมพ์
            </button>
          </div>
        </div>
        <fieldset className="flex flex-wrap gap-2 text-xs">
          <legend className="sr-only">ข้อมูลใน QR</legend>
          {(
            [
              ["link", "ลิงก์ไปหน้าเครื่องในเว็บ"],
              ["text", "รายละเอียดเครื่องเป็นข้อความ (ไม่ต้องใช้เว็บ)"],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 ${
                mode === value ? "border-primary bg-primary/10 font-semibold text-foreground" : "border-border bg-card text-muted-foreground"
              }`}
            >
              <input
                type="radio"
                name="label-mode"
                value={value}
                checked={mode === value}
                onChange={() => setMode(value)}
                className="accent-primary"
              />
              {label}
            </label>
          ))}
        </fieldset>
        <label className="flex flex-wrap items-center gap-2 text-xs text-foreground">
          เริ่มพิมพ์ที่ดวงที่
          <input
            type="number"
            min={1}
            max={PER_PAGE}
            value={start}
            onChange={(e) => {
              const n = Math.trunc(Number(e.target.value));
              setStart(Number.isFinite(n) ? Math.min(PER_PAGE, Math.max(1, n)) : 1);
            }}
            className="h-8 w-16 rounded-md border border-border bg-card px-2 text-center"
          />
          <span className="text-muted-foreground">
            (นับซ้ายไปขวา บนลงล่าง 1–{PER_PAGE} ใช้กับแผ่นที่ลอกสติกเกอร์ไปแล้วบางดวง)
          </span>
        </label>
        {mode === "link" && origin && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            สแกนแล้วเปิดหน้ารายละเอียดเครื่องในเว็บ เช่น{" "}
            <span className="break-all font-mono text-foreground">
              {scanUrl(origin, labels[0]?.code ?? "NB-0001")}
            </span>{" "}
            ข้อมูลเป็นปัจจุบันเสมอ แก้ข้อมูลเครื่องแล้วไม่ต้องพิมพ์ใหม่ (ต้องพิมพ์ใหม่เฉพาะตอนเปลี่ยนรหัสทรัพย์สิน)
            คนนอกที่สแกนเห็นแค่ว่าเป็นทรัพย์สินบริษัท พนักงานต้องเข้าสู่ระบบก่อน
          </p>
        )}
        {mode === "text" ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            สแกนด้วยกล้องมือถือแล้วเห็นรายละเอียดเครื่องทันที ใครสแกนก็อ่านได้ จึงไม่ใส่ชื่อพนักงานที่ถือเครื่อง
            TeamViewer ID และหมายเหตุ ข้อมูลเป็นของวันที่พิมพ์ ถ้าแก้ข้อมูลเครื่องต้องพิมพ์สติกเกอร์ใหม่
          </p>
        ) : null}
        {mode === "text" && cut.length > 0 && (
          <p className="rounded-lg border border-amber-500/40 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            {cut.length.toLocaleString()} ดวงข้อมูลยาวเกินกว่าที่ QR ขนาดนี้ใส่ได้ จึงตัดบางบรรทัดออก:{" "}
            {cut
              .slice(0, 5)
              .map((l) => `${l.code} (ไม่มี${l.omitted.join(", ")})`)
              .join(" · ")}
            {cut.length > 5 && " ..."}
          </p>
        )}
        {mode === "link" && origin && isLocalOrigin(origin) && (
          <p
            role="alert"
            className="rounded-lg border border-amber-500/40 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
          >
            QR จะพาไปที่ {origin} ซึ่งเป็นที่อยู่ในเครื่อง/วงแลน มือถือที่ไม่ได้อยู่ในเครื่องหรือวงแลนนี้จะเปิดไม่ได้
            ใช้ทดลองได้ แต่สติกเกอร์ที่ติดจริงต้องรอตั้งโดเมนของเว็บ (CORS_ORIGIN ใน .env) ก่อนพิมพ์
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          ตอนพิมพ์ให้ตั้งขนาดกระดาษ A4 และสเกล 100% (ไม่ย่อให้พอดีหน้า) เส้นประคือแนวตัด
        </p>
        {error && <p className="text-xs text-rose-600">{error}</p>}
        {devices?.length === 0 && (
          <p className="text-xs text-muted-foreground">
            ไม่มีอุปกรณ์ให้พิมพ์ เลือกจากหน้ารายชื่ออุปกรณ์แล้วกด &quot;พิมพ์ QR&quot;
          </p>
        )}
      </div>

      <div className="label-sheets space-y-4 print:space-y-0">
        {pages.map((page, i) => (
          <section
            key={i}
            className="label-page mx-auto grid h-[297mm] w-[210mm] grid-cols-[repeat(3,50mm)] content-start justify-center gap-0 bg-white px-[15mm] py-[13.5mm] shadow-card print:shadow-none"
          >
            {page.map((l, j) =>
              l ? (
                <Label key={l.device.id} code={l.code} qrText={l.qrText} />
              ) : (
                <div key={`empty-${j}`} className="h-[30mm] w-[50mm]" />
              ),
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
