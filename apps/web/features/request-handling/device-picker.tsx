"use client";

import { useId, useMemo, useState } from "react";
import type { Device } from "@/lib/api";
import { inputClass } from "@/components/ui/form-fields";

/**
 * ช่อง "ชื่ออุปกรณ์" ตอนออกใบเบิก: กดแล้วมีรายการอุปกรณ์ที่ว่างให้เลือก (พิมพ์เพื่อค้นหา)
 * เลือกแล้วหน้าจัดการเอาข้อมูลไปเติมช่องอื่นของใบเบิก ยังพิมพ์ชื่อเองได้ (ไม่ต้องเลือกจากรายการ)
 * เลือกอุปกรณ์ = อ้างอิงเท่านั้น ไม่ได้จับคู่อุปกรณ์กับผู้ขอให้
 */
export function DevicePicker({
  devices,
  preferType,
  takenBy,
  value,
  maxLength,
  placeholder,
  onType,
  onPick,
}: {
  /** อุปกรณ์ที่ว่าง (สถานะใช้งานได้ และไม่ได้ถูกจับคู่อยู่) */
  devices: Device[];
  /** ประเภทที่ผู้ขอขอ: แสดงก่อน */
  preferType: string;
  /** อุปกรณ์ที่ถูกเลือกใส่ใบเบิกอื่นแล้ว: id -> เลขที่ใบ (แสดงคำเตือน API ไม่ให้ออกใบซ้ำ) */
  takenBy: Map<number, string>;
  value: string;
  maxLength: number;
  placeholder?: string;
  onType: (v: string) => void;
  onPick: (d: Device) => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  // กรองตามที่พิมพ์เฉพาะหลังผู้ใช้เริ่มพิมพ์ (เพิ่งกดเข้าช่อง = แสดงทั้งหมด)
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(0);

  const options = useMemo(() => {
    const q = typed ? value.trim().toLowerCase() : "";
    return devices
      .filter((d) => {
        if (!q) return true;
        return [d.device_name, d.device_type, d.brand, d.model, d.serial_number, d.teamview_id]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .sort(
        (a, b) =>
          Number(b.device_type === preferType) - Number(a.device_type === preferType) ||
          (a.device_name ?? "").localeCompare(b.device_name ?? "", "th"),
      );
  }, [devices, preferType, typed, value]);

  const pick = (d: Device) => {
    onPick(d);
    setOpen(false);
    setTyped(false);
  };

  return (
    <div className="relative">
      <input
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        required
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        autoComplete="off"
        onFocus={() => {
          setOpen(true);
          setTyped(false);
          setActive(0);
        }}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onType(e.target.value);
          setTyped(true);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (!open || options.length === 0) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, options.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter") {
            // ไม่ให้ Enter ส่งฟอร์มอนุมัติตอนกำลังเลือกจากรายการ
            e.preventDefault();
            pick(options[active]);
          } else if (e.key === "Escape") {
            e.stopPropagation();
            setOpen(false);
          }
        }}
        className={inputClass("sm")}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-border bg-card py-1 shadow-xl"
        >
          {options.length === 0 ? (
            <li className="px-3 py-2 text-xs text-muted-foreground">
              {devices.length === 0
                ? "ไม่มีอุปกรณ์ว่างในคลัง พิมพ์ชื่ออุปกรณ์เองได้"
                : "ไม่พบอุปกรณ์ที่ตรงกับคำค้นหา ใช้ชื่อที่พิมพ์ได้เลย"}
            </li>
          ) : (
            options.map((d, i) => {
              const taken = takenBy.get(d.id);
              return (
                <li
                  key={d.id}
                  role="option"
                  aria-selected={i === active}
                  // mousedown ก่อน blur ของช่อง ไม่งั้นรายการปิดก่อนคลิกติด
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(d);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={`cursor-pointer px-3 py-2 text-xs ${i === active ? "bg-muted" : ""}`}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-foreground">
                      {d.device_name || [d.brand, d.model].filter(Boolean).join(" ") || "-"}
                    </span>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-2xs text-muted-foreground">
                      {d.device_type}
                    </span>
                    <span className="ml-auto rounded-full bg-emerald-500/10 px-2 py-0.5 text-2xs font-medium text-emerald-700 dark:text-emerald-300">
                      ว่าง
                    </span>
                  </div>
                  <div className="mt-0.5 text-2xs text-muted-foreground">
                    {[d.brand, d.model, d.serial_number && `S/N ${d.serial_number}`]
                      .filter(Boolean)
                      .join(" · ") || "-"}
                  </div>
                  {taken && (
                    <div className="mt-0.5 text-2xs font-medium text-amber-700 dark:text-amber-300">
                      เลือกใส่ใบเบิก {taken} แล้ว (ยังไม่ได้จับคู่)
                    </div>
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}

/** สเปคเครื่องจากข้อมูลอุปกรณ์ (CPU, การ์ดจอ, RAM, ดิสก์) */
export const deviceSpec = (d: Device) =>
  [d.cpu, d.vga, d.ram, d.hdd].filter((v) => v && v.trim()).join(", ");

/** ชื่อที่ใช้ในใบเบิก: ชื่ออุปกรณ์ หรือ ยี่ห้อ + รุ่น */
export const deviceLabel = (d: Device) =>
  d.device_name?.trim() || [d.brand, d.model].filter(Boolean).join(" ") || d.device_type;
