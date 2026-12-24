"use client";

import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Employee } from "@/lib/api";
import { inputClass } from "@/components/ui/form-fields";
import { SearchIcon, XIcon } from "@/components/ui/icons";

/** ความสูงสูงสุดของรายการ (px ตรงกับ max-h-52) ใช้ตัดสินว่าจะกางลงหรือกางขึ้น */
const LIST_MAX_HEIGHT = 208;

type ListPosition = { left: number; width: number; top?: number; bottom?: number };

/** แสดงผลค้นหาไม่เกินเท่านี้ (พิมพ์เพิ่มเพื่อกรอง) */
const MAX_RESULTS = 30;

const fullName = (e: Employee) => `${e.first_name} ${e.last_name}`;

/**
 * ช่องผู้ร้องขอของการจับคู่ไซต์งาน: ค้นหาเลือกจากพนักงานที่ทำงานอยู่ หรือพิมพ์ชื่อเองได้ (เช่น ผู้รับเหมา)
 * เก็บเป็นข้อความชื่อ ไม่ผูกกับพนักงาน (ไม่ต้องเซ็น)
 * รายการลอยทับ (portal ไปที่ body) ไม่ดันหน้าต่างให้ยืด และไม่ถูกหน้าต่างที่ตัดส่วนล้นบัง
 * ที่ใต้ช่องไม่พอ = กางขึ้นด้านบนแทน
 */
export function RequesterInput({
  value,
  onChange,
  employees,
}: {
  value: string;
  onChange: (value: string) => void;
  employees: Employee[];
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const activeEmployees = useMemo(() => employees.filter((e) => e.status === "ACTIVE"), [employees]);
  const q = value.trim().toLowerCase();
  const matches = useMemo(
    () =>
      activeEmployees
        .filter((e) =>
          [e.employee_code, e.first_name, e.last_name, e.department, e.location]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(q),
        )
        .slice(0, MAX_RESULTS),
    [activeEmployees, q],
  );
  // ชื่อที่ใส่ตรงกับพนักงานในระบบ = แสดงรหัส/แผนกใต้ช่อง
  const picked = activeEmployees.find((e) => fullName(e) === value.trim());
  const showList = open && !picked && matches.length > 0;

  // ตำแหน่งรายการตามช่องกรอก (อัปเดตตอนเลื่อนหน้าต่าง/เปลี่ยนขนาดจอ)
  const inputRef = useRef<HTMLInputElement>(null);
  const [position, setPosition] = useState<ListPosition | null>(null);
  useLayoutEffect(() => {
    if (!showList) return;
    const place = () => {
      const r = inputRef.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom;
      setPosition(
        below < LIST_MAX_HEIGHT + 12 && r.top > below
          ? { left: r.left, width: r.width, bottom: window.innerHeight - r.top + 4 }
          : { left: r.left, width: r.width, top: r.bottom + 4 },
      );
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [showList]);

  const choose = (e: Employee) => {
    onChange(fullName(e));
    setOpen(false);
  };

  const onKeyDown = (ev: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showList) {
      if (ev.key === "ArrowDown") setOpen(true);
      return;
    }
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      const step = ev.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + matches.length) % matches.length);
    } else if (ev.key === "Enter") {
      // เลือกจากรายการ ไม่ส่งฟอร์ม
      ev.preventDefault();
      if (matches[active]) choose(matches[active]);
    } else if (ev.key === "Escape") {
      // ปิดแค่รายการ ไม่ปิดหน้าต่าง
      ev.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          maxLength={100}
          value={value}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onChange={(e) => {
            onChange(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          placeholder="ค้นหาพนักงาน หรือพิมพ์ชื่อเอง"
          autoComplete="off"
          className={`${inputClass()} pl-9 ${value ? "pr-28" : "pr-8"}`}
        />
        {/* บอกในช่องว่าเป็นพนักงานในระบบ (รหัส) หรือชื่อที่พิมพ์เอง ไม่เพิ่มบรรทัดใต้ช่อง */}
        {value.trim() && !showList && (
          <span
            title={
              picked
                ? [picked.employee_code, picked.department, picked.location].filter(Boolean).join(" · ")
                : "ไม่ใช่พนักงานในระบบ"
            }
            className={`pointer-events-none absolute top-1/2 right-8 max-w-20 -translate-y-1/2 truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${
              picked ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
            }`}
          >
            {picked ? picked.employee_code : "พิมพ์เอง"}
          </span>
        )}
        {value && (
          <button
            type="button"
            aria-label="ล้างชื่อผู้ร้องขอ"
            onMouseDown={(e) => {
              e.preventDefault();
              onChange("");
              setActive(0);
            }}
            className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {showList &&
        position &&
        createPortal(
        <ul
          id={listId}
          role="listbox"
          style={position}
          className="fixed z-[60] max-h-52 overflow-y-auto rounded-lg border border-border bg-background p-1 shadow-lg"
        >
          {matches.map((e, i) => (
            <li
              key={e.id}
              role="option"
              aria-selected={i === active}
              onMouseDown={(ev) => {
                ev.preventDefault();
                choose(e);
              }}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs ${
                i === active ? "bg-primary/10" : ""
              }`}
            >
              <span className="block min-w-0">
                <span className="block truncate font-medium text-foreground">{fullName(e)}</span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {[e.employee_code, e.department, e.location].filter(Boolean).join(" · ")}
                </span>
              </span>
            </li>
          ))}
        </ul>,
          document.body,
        )}
    </div>
  );
}
