"use client";

import { useMemo, useState } from "react";
import {
  type DeviceAssignmentRow,
  type ReturnCondition,
  type SettingOption,
  returnFromSite,
} from "@/lib/api";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { inputClass } from "@/components/ui/form-fields";
import { Undo2Icon } from "@/components/ui/icons";
import { RETURN_CONDITIONS, closedOptionValues } from "@/lib/constants";
import { errorMessage, today } from "@/lib/utils";

/**
 * รับคืนอุปกรณ์จากไซต์งานทีละหลายเครื่อง (เช่น ปิดโครงการแล้วส่ง router กลับสำนักงานใหญ่)
 * ไม่มีคนเซ็น: ระบบเก็บสภาพตอนรับและชื่อ IT ที่บันทึก
 */
export function SiteReturnDialog({
  assignments,
  settings,
  initialSite,
  onSaved,
  onClose,
}: {
  /** รายการจับคู่ทั้งหมด (เลือกเฉพาะที่อยู่ไซต์และยังไม่คืนเอง) */
  assignments: DeviceAssignmentRow[];
  settings: SettingOption[];
  initialSite?: string;
  onSaved: (rows: DeviceAssignmentRow[]) => void;
  onClose: () => void;
}) {
  const atSite = useMemo(
    () => assignments.filter((a) => a.site_location && a.returned_at === null),
    [assignments],
  );
  const closed = useMemo(
    () => new Set(closedOptionValues(settings, "LOCATION").map((v) => v.toLowerCase())),
    [settings],
  );
  // ไซต์ที่มีอุปกรณ์ค้าง: ไซต์ที่ปิดโครงการแล้วขึ้นก่อน
  const sites = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of atSite) counts.set(a.site_location!, (counts.get(a.site_location!) ?? 0) + 1);
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count, closed: closed.has(name.toLowerCase()) }))
      .sort((a, b) => Number(b.closed) - Number(a.closed) || a.name.localeCompare(b.name, "th"));
  }, [atSite, closed]);

  const [site, setSite] = useState(
    initialSite && sites.some((s) => s.name === initialSite) ? initialSite : (sites[0]?.name ?? ""),
  );
  const rows = atSite.filter((a) => a.site_location === site);
  // เครื่องที่ติ๊กรับคืน → สภาพ (ไม่ติ๊ก = ยังไม่ได้รับ เครื่องยังอยู่ที่ไซต์)
  const [picked, setPicked] = useState<Record<number, ReturnCondition>>({});
  const [returnedAt, setReturnedAt] = useState(today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chosen = rows.filter((a) => picked[a.id]);
  const allPicked = rows.length > 0 && chosen.length === rows.length;
  // วันที่รับคืนต้องไม่ก่อนวันที่ติดตั้งของทุกเครื่องที่เลือก
  const minDate = chosen.reduce((m, a) => (a.assigned_at > m ? a.assigned_at : m), "");

  const changeSite = (name: string) => {
    setSite(name);
    setPicked({});
    setError(null);
  };
  const toggle = (id: number) =>
    setPicked((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = "GOOD";
      return next;
    });
  const toggleAll = () =>
    setPicked(allPicked ? {} : Object.fromEntries(rows.map((a) => [a.id, picked[a.id] ?? "GOOD"])));

  const handleSave = async () => {
    if (chosen.length === 0) {
      setError("กรุณาเลือกอุปกรณ์ที่ได้รับคืนอย่างน้อย 1 เครื่อง");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const saved = await returnFromSite({
        site_location: site,
        returned_at: returnedAt,
        items: chosen.map((a) => ({ id: a.id, condition: picked[a.id] })),
      });
      onSaved(saved);
    } catch (err) {
      setError(errorMessage(err, "บันทึกการรับคืนไม่สำเร็จ"));
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      tone="info"
      icon={Undo2Icon}
      wide
      title="รับคืนอุปกรณ์จากไซต์งาน"
      description="เลือกเครื่องที่ได้รับคืนจริงและสภาพตอนรับ ไม่ต้องมีคนเซ็น ระบบบันทึกชื่อคุณเป็นผู้รับคืน"
      note={
        chosen.some((a) => picked[a.id] !== "GOOD")
          ? "เครื่องที่ชำรุดจะเปลี่ยนเป็นส่งซ่อม เครื่องที่สูญหายจะเปลี่ยนเป็นปลดระวาง"
          : undefined
      }
      error={error}
      busy={busy}
      busyLabel="กำลังบันทึก..."
      confirmLabel={chosen.length > 0 ? `รับคืน ${chosen.length} เครื่อง` : "รับคืน"}
      onConfirm={handleSave}
      onClose={onClose}
    >
      {sites.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
          ไม่มีอุปกรณ์ที่ยังอยู่ที่ไซต์งาน
        </p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-foreground">ไซต์งาน</span>
              <select
                value={site}
                onChange={(e) => changeSite(e.target.value)}
                className={inputClass()}
              >
                {sites.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name} · {s.count} เครื่อง{s.closed ? " (ปิดโครงการแล้ว)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-foreground">วันที่รับคืน</span>
              <input
                type="date"
                required
                min={minDate || undefined}
                max={today()}
                value={returnedAt}
                onChange={(e) => setReturnedAt(e.target.value)}
                className={inputClass()}
              />
            </label>
          </div>

          <div className="overflow-hidden rounded-lg border border-border">
            <label className="flex cursor-pointer items-center gap-2 border-b border-border bg-muted/40 px-3 py-2 text-xs font-semibold text-foreground">
              <input type="checkbox" checked={allPicked} onChange={toggleAll} />
              เลือกทั้งหมด ({chosen.length}/{rows.length})
            </label>
            <ul className="max-h-72 divide-y divide-border overflow-y-auto">
              {rows.map((a) => {
                const condition = picked[a.id];
                return (
                  <li key={a.id} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={!!condition}
                        onChange={() => toggle(a.id)}
                      />
                      <span className="min-w-0 text-xs">
                        <span className="block truncate font-medium text-foreground">
                          {a.device_name}
                          <span className="ml-1.5 font-normal text-muted-foreground">{a.device_type}</span>
                        </span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {[a.asset_code ?? a.serial_number, a.site_spot, `ติดตั้ง ${a.assigned_at}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                    </label>
                    {condition && (
                      <div className="flex shrink-0 gap-1" role="radiogroup" aria-label="สภาพตอนรับ">
                        {RETURN_CONDITIONS.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            role="radio"
                            aria-checked={condition === c.value}
                            title={c.hint}
                            onClick={() => setPicked((prev) => ({ ...prev, [a.id]: c.value }))}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                              condition === c.value
                                ? `${c.tone} border-transparent`
                                : "border-border text-muted-foreground hover:bg-muted"
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </ConfirmDialog>
  );
}
