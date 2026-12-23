"use client";

import { useState } from "react";
import type { Device } from "@/lib/api";
import { DevicePicker, deviceLabel } from "@/features/request-handling/device-picker";

/**
 * ใบเบิก/ยืมที่ขอหลายเครื่อง: เลือกเครื่องที่ 2 เป็นต้นไปจากคลัง (เครื่องแรกเลือกในช่อง "ชื่ออุปกรณ์" ด้านบน)
 * ต้องเลือกจากรายการเท่านั้น (พิมพ์เพื่อค้นหา) เครื่องที่เลือกในช่องอื่นของใบนี้แล้วไม่แสดงซ้ำ
 */
export function ExtraDevicesFields({
  devices,
  preferType,
  takenBy,
  first,
  value,
  onChange,
}: {
  /** อุปกรณ์ที่ว่าง */
  devices: Device[];
  preferType: string;
  takenBy: Map<number, string>;
  /** เครื่องแรกที่เลือกไว้ด้านบน (ไม่ให้เลือกซ้ำ) */
  first: Device | null;
  /** เครื่องที่ 2..N (null = ยังไม่เลือก) */
  value: (Device | null)[];
  onChange: (next: (Device | null)[]) => void;
}) {
  const pickedIds = new Set(
    [first, ...value].filter((d): d is Device => d !== null).map((d) => d.id),
  );
  const setAt = (index: number, d: Device | null) =>
    onChange(value.map((v, i) => (i === index ? d : v)));

  return (
    <fieldset className="rounded-xl border border-border p-4 text-left">
      <legend className="px-1 text-xs font-semibold text-foreground">
        อุปกรณ์เครื่องที่ 2-{value.length + 1} (เลือกจากคลัง)
      </legend>
      <p className="mb-3 text-2xs text-muted-foreground">
        ใบนี้ขอ {value.length + 1} เครื่อง เลือกเครื่องแรกที่ช่อง &quot;ชื่ออุปกรณ์&quot; ด้านบน
        แล้วเลือกเครื่องที่เหลือจากคลังให้ครบ ทุกเครื่องพิมพ์เป็นตารางในส่วนรับมอบ และจับคู่ทีละเครื่องที่หน้าจับคู่อุปกรณ์
      </p>
      <div className="space-y-2">
        {value.map((d, i) => (
          <ExtraDeviceRow
            key={i}
            no={i + 2}
            picked={d}
            devices={devices.filter((x) => x.id === d?.id || !pickedIds.has(x.id))}
            preferType={preferType}
            takenBy={takenBy}
            onPick={(x) => setAt(i, x)}
            onClear={() => setAt(i, null)}
          />
        ))}
      </div>
    </fieldset>
  );
}

function ExtraDeviceRow({
  no,
  picked,
  devices,
  preferType,
  takenBy,
  onPick,
  onClear,
}: {
  no: number;
  picked: Device | null;
  devices: Device[];
  preferType: string;
  takenBy: Map<number, string>;
  onPick: (d: Device) => void;
  onClear: () => void;
}) {
  // ข้อความค้นหา (ยังไม่เลือก) · เลือกแล้วแสดงชื่อเครื่อง
  const [query, setQuery] = useState("");
  return (
    <div className="flex items-start gap-2">
      <span className="mt-2 w-6 shrink-0 text-right text-xs font-semibold text-muted-foreground">
        {no}.
      </span>
      <div className="min-w-0 flex-1">
        {picked ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-1.5 text-xs">
            <span className="min-w-0 truncate">
              <span className="font-medium text-foreground">{deviceLabel(picked)}</span>
              {picked.serial_number && (
                <span className="text-muted-foreground"> · S/N {picked.serial_number}</span>
              )}
              {picked.asset_code && (
                <span className="text-muted-foreground"> · {picked.asset_code}</span>
              )}
            </span>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                onClear();
              }}
              className="shrink-0 font-medium text-primary hover:underline"
            >
              เปลี่ยน
            </button>
          </div>
        ) : (
          <DevicePicker
            devices={devices}
            preferType={preferType}
            takenBy={takenBy}
            value={query}
            maxLength={150}
            placeholder={`ค้นหาและเลือกอุปกรณ์เครื่องที่ ${no}`}
            onType={setQuery}
            onPick={onPick}
          />
        )}
      </div>
    </div>
  );
}
