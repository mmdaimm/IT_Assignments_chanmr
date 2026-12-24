"use client";

import { useMemo, useState } from "react";
import {
  createAssignment,
  type Device,
  type DeviceAssignmentRow,
  type Employee,
  type SettingOption,
} from "@/lib/api";
import { RequesterInput } from "@/features/pairing/requester-input";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { inputClass } from "@/components/ui/form-fields";
import { MapPinIcon, PlusIcon, SearchIcon, Trash2Icon, XIcon } from "@/components/ui/icons";
import { optionValues } from "@/lib/constants";
import { dayFromToday, errorMessage, nullIfBlank, today } from "@/lib/utils";

/**
 * จับคู่อุปกรณ์กับไซต์งาน (เช่น router / AP / กล้องที่ติดตั้งที่ไซต์) แทนพนักงาน
 * คนที่ไซต์ร้องขอโดยไม่ได้ส่งใบเข้ามา: ไม่มีใบขอ ไม่มีคนเซ็นรับ ไม่มีกำหนดคืน
 * รับคืนได้ที่หน้าหลัก (ปุ่ม "รับคืนจากไซต์")
 */
export function SitePairing({
  devices,
  employees,
  settings,
  latestByDevice,
  reservedIds,
  onSaved,
}: {
  devices: Device[];
  /** รายชื่อให้เลือกเป็นผู้ร้องขอ (พิมพ์เองได้) */
  employees: Employee[];
  settings: SettingOption[];
  /** การจับคู่ล่าสุดของแต่ละเครื่อง (ยังไม่คืน = ไม่ว่าง) */
  latestByDevice: Map<number, DeviceAssignmentRow>;
  /** เครื่องที่ IT เลือกไว้ให้ใบเบิก/ยืมที่อนุมัติแล้วและยังไม่จับคู่ (API ไม่ให้จับคู่กับไซต์) */
  reservedIds: Set<number>;
  /** โหลดประวัติการจับคู่ใหม่หลังบันทึก */
  onSaved: () => Promise<void>;
}) {
  // ไซต์ที่ปิดโครงการแล้วไม่ขึ้นให้เลือก
  const sites = optionValues(settings, "LOCATION");
  const [site, setSite] = useState("");
  const [spot, setSpot] = useState("");
  const [requester, setRequester] = useState("");
  const [picked, setPicked] = useState<Device[]>([]);
  const [search, setSearch] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [assignedAt, setAssignedAt] = useState(today);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[] | null>(null);
  const [done, setDone] = useState<number | null>(null);

  const available = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((d) => {
      if (d.status !== "AVAILABLE") return false;
      if (latestByDevice.get(d.id)?.returned_at === null) return false;
      if (reservedIds.has(d.id)) return false;
      if (picked.some((p) => p.id === d.id)) return false;
      if (!q) return true;
      return [d.device_name, d.asset_code, d.serial_number, d.brand, d.model, d.device_type]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [devices, latestByDevice, reservedIds, picked, search]);

  const ready = !!site && picked.length > 0;

  const handleSave = async () => {
    setBusy(true);
    const failed: Device[] = [];
    const messages: string[] = [];
    for (const d of picked) {
      try {
        await createAssignment({
          device_id: d.id,
          site_location: site,
          site_spot: nullIfBlank(spot),
          site_requester: nullIfBlank(requester),
          assigned_at: assignedAt,
          returned_at: null,
          note: nullIfBlank(note),
        });
      } catch (err) {
        failed.push(d);
        messages.push(`${d.device_name}: ${errorMessage(err, "บันทึกไม่สำเร็จ")}`);
      }
    }
    await onSaved().catch(() => undefined);
    // เหลือเฉพาะเครื่องที่ไม่สำเร็จ กดบันทึกซ้ำได้โดยไม่ชนเครื่องที่บันทึกแล้ว
    setPicked(failed);
    setBusy(false);
    setConfirmOpen(false);
    if (messages.length > 0) {
      setErrors(messages);
    } else {
      setDone(picked.length);
      setSpot("");
      setRequester("");
      setNote("");
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
      <h2 className="text-sm font-semibold text-foreground">จับคู่อุปกรณ์กับไซต์งาน</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        สำหรับอุปกรณ์ที่ติดตั้งประจำไซต์ เช่น router ที่คนที่ไซต์ร้องขอโดยไม่ได้ส่งใบเข้ามา ไม่มีคนเซ็นรับ
        และไม่มีกำหนดคืน · รับคืนได้ที่หน้าหลัก
      </p>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-foreground">
            ไซต์งาน<span className="ml-0.5 text-rose-500">*</span>
          </span>
          <select value={site} onChange={(e) => setSite(e.target.value)} className={inputClass()}>
            <option value="">- เลือกไซต์งาน -</option>
            {sites.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-foreground">จุดติดตั้ง</span>
          <input
            type="text"
            maxLength={100}
            value={spot}
            onChange={(e) => setSpot(e.target.value)}
            placeholder="เช่น ตู้ไฟชั้น 2 อาคาร B"
            className={inputClass()}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-foreground">ผู้ร้องขอ</span>
          <RequesterInput value={requester} onChange={setRequester} employees={employees} />
        </label>
      </div>

      <div className="relative mt-3">
        <span className="mb-1.5 block text-xs font-semibold text-foreground">
          อุปกรณ์<span className="ml-0.5 text-rose-500">*</span>
        </span>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onFocus={() => setDropdownOpen(true)}
            onBlur={() => setDropdownOpen(false)}
            onChange={(e) => {
              setSearch(e.target.value);
              setDropdownOpen(true);
            }}
            placeholder="- ค้นหาชื่ออุปกรณ์ รหัส หรือ Serial (เฉพาะเครื่องว่าง) -"
            className="h-10 w-full rounded-lg border border-border bg-background pr-8 pl-9 text-xs text-foreground outline-none focus:border-primary"
          />
          {search && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setSearch("");
              }}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {dropdownOpen && (
          <div className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-border bg-background p-1 shadow-lg">
            {available.length === 0 ? (
              <div className="px-3 py-2 text-xs text-muted-foreground">ไม่มีอุปกรณ์ว่างที่ตรงกับเงื่อนไข</div>
            ) : (
              available.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setPicked((prev) => [...prev, d]);
                    setSearch("");
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-xs text-foreground transition-colors hover:bg-muted"
                >
                  <span className="min-w-0 truncate">
                    <span className="font-medium">{d.device_name}</span>
                    <span className="ml-2 text-muted-foreground">
                      {[d.device_type, d.asset_code ?? d.serial_number].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <PlusIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {picked.length > 0 && (
        <ul className="mt-3 divide-y divide-border overflow-hidden rounded-lg border border-border">
          {picked.map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-3 py-2 text-xs">
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium text-foreground">{d.device_name}</span>
                <span className="ml-2 text-muted-foreground">
                  {[d.device_type, d.asset_code ?? d.serial_number].filter(Boolean).join(" · ")}
                </span>
              </span>
              <button
                type="button"
                title="นำออกจากรายการ"
                onClick={() => setPicked((prev) => prev.filter((p) => p.id !== d.id))}
                className="rounded-lg p-1.5 text-rose-500 transition-colors hover:bg-rose-50 dark:hover:bg-rose-500/10"
              >
                <Trash2Icon className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          disabled={!ready}
          onClick={() => setConfirmOpen(true)}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-5 text-xs font-semibold text-white transition-colors hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <MapPinIcon className="h-4 w-4" />
          จับคู่กับไซต์ ({picked.length} เครื่อง)
        </button>
      </div>

      {confirmOpen && (
        <ConfirmDialog
          tone="success"
          icon={MapPinIcon}
          title="ยืนยันการจับคู่กับไซต์งาน?"
          description={`ติดตั้งอุปกรณ์ ${picked.length} เครื่องที่ไซต์ ${site}${spot.trim() ? ` · ${spot.trim()}` : ""}`}
          subject={
            <ul className="-my-1 max-h-44 divide-y divide-border overflow-y-auto">
              {picked.map((d) => (
                <li key={d.id} className="truncate py-2 text-xs font-semibold text-foreground">
                  {d.device_name}
                  <span className="ml-2 font-normal text-muted-foreground">{d.device_type}</span>
                </li>
              ))}
            </ul>
          }
          note="ไม่มีใบขอและไม่มีคนเซ็นรับ ระบบบันทึกชื่อคุณเป็นผู้ทำรายการ"
          busy={busy}
          busyLabel="กำลังบันทึก..."
          confirmLabel={`บันทึก ${picked.length} เครื่อง`}
          onConfirm={handleSave}
          onClose={() => setConfirmOpen(false)}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-foreground">วันที่ติดตั้ง</span>
              <input
                type="date"
                required
                max={dayFromToday(30)}
                value={assignedAt}
                onChange={(e) => setAssignedAt(e.target.value)}
                className={inputClass()}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-foreground">หมายเหตุ</span>
              <input
                type="text"
                maxLength={255}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น ส่งไปกับรถขนของ"
                className={inputClass()}
              />
            </label>
          </div>
        </ConfirmDialog>
      )}

      {errors && (
        <ConfirmDialog
          tone="warning"
          title="บันทึกได้บางรายการ"
          description="เครื่องที่ไม่สำเร็จยังอยู่ในรายการ"
          subject={
            <ul className="max-h-44 space-y-1.5 overflow-y-auto text-xs text-rose-700 dark:text-rose-300">
              {errors.map((msg) => (
                <li key={msg}>{msg}</li>
              ))}
            </ul>
          }
          cancelLabel={null}
          confirmLabel="ตกลง"
          onConfirm={() => setErrors(null)}
          onClose={() => setErrors(null)}
        />
      )}
      {done !== null && (
        <ConfirmDialog
          tone="success"
          title="จับคู่กับไซต์งานสำเร็จ"
          description={`บันทึกอุปกรณ์ ${done} เครื่องที่ไซต์ ${site} แล้ว`}
          cancelLabel={null}
          confirmLabel="ตกลง"
          onConfirm={() => setDone(null)}
          onClose={() => setDone(null)}
        />
      )}
    </div>
  );
}
