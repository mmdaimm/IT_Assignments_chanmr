"use client";

import { useMemo, useState } from "react";
import { useRefreshOnReturn, useServerState } from "@/hooks";
import {
  createAssignment,
  getAssignments,
  type Device,
  type DeviceAssignmentRow,
  type DeviceRequest,
  type Employee,
  type SettingOption,
  requestDeviceIds,
} from "@/lib/api";
import { inputClass } from "@/components/ui/form-fields";
import { dayFromToday, errorMessage, nullIfBlank, today } from "@/lib/utils";
import {
  ArrowRightIcon,
  Link2Icon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from "@/components/ui/icons";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { RequestDocLinks } from "@/features/requests/request-doc-links";
import {
  BORROW_BADGE,
  REQUEST_TYPE_LABEL,
  docsAllowPairing,
  holderName,
} from "@/lib/constants";
import {
  PendingReturns,
  pendingReturns,
} from "@/features/pairing/pending-returns";
import { SitePairing } from "@/features/pairing/site-pairing";

/** รายการจากใบเบิกที่เอกสารที่เซ็นยังไม่ครบ = ยังจับคู่ไม่ได้ (ใบเบิกแบบใหม่: ใบเบิกที่เซ็น · ใบเก่า: + ใบรับที่เซ็น หรือ IT ปิดใบแล้ว) */
const docsIncomplete = (item: PairingDraftItem) => !!item.request && !docsAllowPairing(item.request);

type PairingDraftItem = {
  employee: Employee;
  device: Device;
  latestAssignment: DeviceAssignmentRow | null;
  /** มาจากใบเบิกที่อนุมัติแล้ว (IT เลือกอุปกรณ์ไว้ตอนอนุมัติ) */
  request?: Pick<
    DeviceRequest,
    | "id"
    | "request_no"
    | "request_type"
    | "return_due"
    | "status"
    | "issued_at"
    | "has_signed"
    | "has_receipt"
    | "docs_waived_at"
  >;
};

/**
 * ใบเบิกที่อนุมัติแล้วแต่ยังไม่ได้จับคู่ = ยังไม่มีการจับคู่อุปกรณ์ชิ้นนั้นกับผู้ขอ
 * ตั้งแต่วันที่อนุมัติ (ถ้าจับคู่แล้วคืนเครื่องภายหลัง ใบนั้นก็ไม่กลับมาอีก)
 * ใบที่ขอหลายเครื่อง: 1 แถวต่อเครื่องที่ยังไม่จับคู่ (อ้างใบเดียวกัน)
 */
function requestItems(
  requests: DeviceRequest[],
  employees: Employee[],
  devices: Device[],
  assignments: DeviceAssignmentRow[],
  latestByDevice: Map<number, DeviceAssignmentRow>,
): PairingDraftItem[] {
  const items: PairingDraftItem[] = [];
  for (const r of requests) {
    const employee = employees.find(
      (e) => e.id === r.employee_id && e.status === "ACTIVE",
    );
    if (!employee) continue;
    const approvedOn = (r.reviewed_at ?? r.created_at).slice(0, 10);
    for (const deviceId of requestDeviceIds(r)) {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) continue;
      // ตรงกับ devicePairedSql ของ API
      const paired = assignments.some(
        (a) =>
          a.device_id === device.id &&
          a.employee_id === employee.id &&
          (a.request_id === r.id || a.assigned_at.slice(0, 10) >= approvedOn),
      );
      if (paired) continue;
      items.push({
        employee,
        device,
        latestAssignment: latestByDevice.get(device.id) ?? null,
        request: {
          id: r.id,
          request_no: r.request_no,
          request_type: r.request_type,
          return_due: r.return_due,
          status: r.status,
          issued_at: r.issued_at,
          has_signed: r.has_signed,
          has_receipt: r.has_receipt,
          docs_waived_at: r.docs_waived_at,
        },
      });
    }
  }
  return items;
}

export function PairingView({
  employees,
  devices,
  assignments,
  approvedRequests,
  returnRequests,
  settings,
}: {
  employees: Employee[];
  devices: Device[];
  assignments: DeviceAssignmentRow[];
  /** รายชื่อไซต์งาน (สถานที่) สำหรับจับคู่กับไซต์ */
  settings: SettingOption[];
  /** ใบเบิก/ยืมที่อนุมัติแล้วและเลือกอุปกรณ์จากคลังไว้ */
  approvedRequests: DeviceRequest[];
  /** ใบขอคืนที่อนุมัติแล้ว (รอ IT กดบันทึกคืน) */
  returnRequests: DeviceRequest[];
}) {
  // ข้อมูลพนักงาน/อุปกรณ์มาจาก server ตอนเปิดหน้า ส่วนประวัติการจับคู่โหลดใหม่หลังบันทึกทุกครั้ง
  const [latestAssignments, setLatestAssignments] =
    useServerState<DeviceAssignmentRow[]>(assignments);
  // กลับมาหน้านี้ = โหลดใบเบิกที่เพิ่งอนุมัติ/ประวัติจับคู่ล่าสุด
  useRefreshOnReturn();

  // จับคู่กับพนักงาน (ตามใบขอหรือเพิ่มเอง) หรือกับไซต์งาน (ไม่มีคนเซ็นรับ)
  const [mode, setMode] = useState<"employee" | "site">("employee");

  // State สำหรับค้นหาและเลือกพนักงาน (เฉพาะ ACTIVE)
  const [empSearch, setEmpSearch] = useState("");
  const [selectedEmpId, setSelectedEmpId] = useState<number | null>(null);
  const [empDropdownOpen, setEmpDropdownOpen] = useState(false);

  // State สำหรับค้นหาและเลือกอุปกรณ์ (เฉพาะที่ว่างหรือคืนแล้ว)
  const [devSearch, setDevSearch] = useState("");
  const [selectedDevId, setSelectedDevId] = useState<number | null>(null);
  const [devDropdownOpen, setDevDropdownOpen] = useState(false);

  // รายการที่กดปุ่ม "เพิ่ม" เข้ามาในตารางด้านล่าง
  const [queue, setQueue] = useState<PairingDraftItem[]>([]);

  // State สำหรับ Modal ยืนยันและแจ้งเตือนผลลัพธ์
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [assignedAt, setAssignedAt] = useState(today);
  // กำหนดคืนของรายการจากใบยืมที่ IT แก้ในหน้าต่างยืนยัน (key = device id ไม่มี = ตามใบ)
  const [dueDates, setDueDates] = useState<Record<number, string>>({});
  const borrowDue = (item: PairingDraftItem) =>
    dueDates[item.device.id] ?? item.request?.return_due ?? "";
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // ผลการบันทึกจับคู่: แสดงในหน้าต่างแจ้งผล (สำเร็จทั้งหมด / บางรายการล้มเหลว)
  const [result, setResult] = useState<{
    successCount: number;
    errors: string[];
  } | null>(null);
  // หน้าต่างแจ้งเตือนทั่วไป (แทน alert ของ browser)
  const [notice, setNotice] = useState<{
    title: string;
    description: string;
  } | null>(null);

  // หาประวัติการจับคู่ล่าสุดของอุปกรณ์แต่ละชิ้น (ไม่ว่าจะคืนแล้วหรือกำลังใช้งาน)
  const latestAssignmentByDevice = useMemo(() => {
    const map = new Map<number, DeviceAssignmentRow>();
    for (const a of latestAssignments) {
      const existing = map.get(a.device_id);
      // เลือกรายการที่มี id ล่าสุด
      if (!existing || a.id > existing.id) {
        map.set(a.device_id, a);
      }
    }
    return map;
  }, [latestAssignments]);

  // ใบเบิกที่อนุมัติแล้ว: ใส่ลงตารางให้เอง (ข้อมูลจาก server เปลี่ยน = คำนวณใหม่)
  // ใบที่ผู้ใช้กดลบออกจากตารางเอง ไม่ใส่กลับเข้ามาอีกจนกว่าจะเปิดหน้าใหม่ (เก็บ id เครื่อง: ใบหลายเครื่องลบทีละเครื่อง)
  const [dismissed, setDismissed] = useState<Set<number>>(() => new Set());
  const [syncedFrom, setSyncedFrom] = useState<{
    requests: DeviceRequest[];
    assignments: DeviceAssignmentRow[];
  } | null>(null);
  if (
    !syncedFrom ||
    syncedFrom.requests !== approvedRequests ||
    syncedFrom.assignments !== latestAssignments
  ) {
    setSyncedFrom({
      requests: approvedRequests,
      assignments: latestAssignments,
    });
    const fromRequests = requestItems(
      approvedRequests,
      employees,
      devices,
      latestAssignments,
      latestAssignmentByDevice,
    ).filter((i) => !dismissed.has(i.device.id));
    setQueue((prev) => {
      const manual = prev.filter((i) => !i.request);
      return [
        ...fromRequests.filter(
          (i) => !manual.some((m) => m.device.id === i.device.id),
        ),
        ...manual,
      ];
    });
  }

  // 1. กรองพนักงานเฉพาะ ACTIVE + คำค้นหา (รหัส, ชื่อ, นามสกุล, แผนก)
  const activeEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (e.status !== "ACTIVE") return false;
      if (!q) return true;
      const text =
        `${e.employee_code} ${e.first_name} ${e.last_name} ${e.department ?? ""}`.toLowerCase();
      return text.includes(q);
    });
  }, [employees, empSearch]);

  // 2. กรองเฉพาะอุปกรณ์ที่ว่าง/คืนแล้ว + คำค้นหา (ชื่ออุปกรณ์, serial, teamview, ยี่ห้อ, รุ่น, ประเภท)
  const availableDevices = useMemo(() => {
    const q = devSearch.trim().toLowerCase();
    return devices.filter((d) => {
      // ตัด RETIRED และ REPAIR ออก
      if (d.status !== "AVAILABLE") return false;
      // ตัดอุปกรณ์ที่ยังถูกจับคู่อยู่ (รายการล่าสุดยังไม่มี returned_at)
      const latest = latestAssignmentByDevice.get(d.id);
      if (latest && latest.returned_at === null) return false;
      // ตัดอุปกรณ์ที่เพิ่มลงตารางด้านล่างแล้ว
      if (queue.some((item) => item.device.id === d.id)) return false;
      if (!q) return true;
      const text = [
        d.device_name,
        d.serial_number,
        d.teamview_id,
        d.teamview_id?.replace(/\s+/g, ""),
        d.brand,
        d.model,
        d.device_type,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return text.includes(q);
    });
  }, [devices, devSearch, latestAssignmentByDevice, queue]);

  // กดปุ่ม "เพิ่ม" เพื่อนำข้อมูลลงตารางด้านล่าง
  const handleAddToQueue = () => {
    if (!selectedEmpId || !selectedDevId) {
      setNotice({
        title: "ข้อมูลยังไม่ครบ",
        description: "กรุณาเลือกรายชื่อพนักงานและอุปกรณ์ให้ครบก่อนกดเพิ่ม",
      });
      return;
    }

    const emp = employees.find((e) => e.id === selectedEmpId);
    const dev = devices.find((d) => d.id === selectedDevId);
    if (!emp || !dev) return;

    // ป้องกันเพิ่มอุปกรณ์ชิ้นเดิมซ้ำในตารางเดียวกัน
    if (queue.some((item) => item.device.id === dev.id)) {
      setNotice({
        title: "อุปกรณ์นี้อยู่ในรายการแล้ว",
        description: `${dev.device_name} ถูกเพิ่มอยู่ในรายการด้านล่างแล้ว`,
      });
      return;
    }

    // เครื่องนี้ IT เลือกไว้ให้ใบเบิก/ยืมที่อนุมัติแล้ว (เช่น ลบออกจากตารางไปแล้วเพิ่มใหม่)
    const fromRequest = requestItems(
      approvedRequests,
      employees,
      devices,
      latestAssignments,
      latestAssignmentByDevice,
    ).find((i) => i.device.id === dev.id);
    if (fromRequest && fromRequest.employee.id === emp.id) {
      // คนเดียวกับผู้ขอ: ใช้รายการจากใบ (มีเลขใบ/กำหนดคืน) แทนการเพิ่มเอง
      setDismissed((prev) => {
        const next = new Set(prev);
        next.delete(fromRequest.device.id);
        return next;
      });
      setQueue((prev) => [...prev, fromRequest]);
    } else {
      const latest = latestAssignmentByDevice.get(dev.id) ?? null;
      setQueue((prev) => [
        ...prev,
        { employee: emp, device: dev, latestAssignment: latest },
      ]);
      if (fromRequest) {
        setNotice({
          title: "อุปกรณ์นี้ถูกเลือกไว้ให้ใบขออื่น",
          description: `${dev.device_name} ถูกเลือกไว้ให้ใบ${REQUEST_TYPE_LABEL[fromRequest.request!.request_type]} ${fromRequest.request!.request_no} ของ ${fromRequest.employee.first_name} ${fromRequest.employee.last_name} ตรวจสอบให้แน่ใจก่อนจับคู่ให้คนอื่น`,
        });
      }
    }

    // ล้างเฉพาะช่องเลือกอุปกรณ์เพื่อให้เลือกชิ้นถัดไปให้พนักงานคนเดิมหรือคนใหม่ได้สะดวก
    setSelectedDevId(null);
    setDevSearch("");
  };

  const handleRemoveFromQueue = (deviceId: number) => {
    const req = queue.find((item) => item.device.id === deviceId)?.request;
    if (req) setDismissed((prev) => new Set(prev).add(deviceId));
    if (req?.request_type === "BORROW") {
      setNotice({
        title: "นำใบยืมออกจากรายการแล้ว",
        description: `ถ้าจับคู่เครื่องนี้ให้ผู้ขอภายหลัง ระบบจะผูกกับใบยืม ${req.request_no} และใส่กำหนดคืนให้เอง (เปิดหน้านี้ใหม่เพื่อให้รายการกลับมา)`,
      });
    }
    setQueue((prev) => prev.filter((item) => item.device.id !== deviceId));
  };

  // ตรวจสอบว่ามีรายการไหนที่อุปกรณ์ยังไม่ว่าง (กำลังใช้งานอยู่หรือส่งซ่อม)
  const blockedItems = useMemo(
    () =>
      queue.filter(
        (item) =>
          item.device.status !== "AVAILABLE" ||
          item.latestAssignment?.returned_at === null ||
          docsIncomplete(item),
      ),
    [queue],
  );

  // กดยืนยันใน Modal เพื่อส่งข้อมูลทั้งหมดลง DB ผ่าน POST /assignments
  const handleConfirmPairing = async () => {
    if (queue.length === 0 || !assignedAt) return;
    setSubmitting(true);

    let successCount = 0;
    const errors: string[] = [];
    const failed: PairingDraftItem[] = [];

    for (const item of queue) {
      try {
        await createAssignment({
          device_id: item.device.id,
          employee_id: item.employee.id,
          assigned_at: assignedAt,
          returned_at: null,
          // รายการจากใบเบิก/ยืม: ไม่ได้ใส่หมายเหตุ = อ้างอิงเลขที่ใบ · ใบยืม API ตั้งกำหนดคืนให้
          note:
            nullIfBlank(note) ??
            (item.request
              ? `ตามใบ${REQUEST_TYPE_LABEL[item.request.request_type]} ${item.request.request_no}`
              : null),
          request_id: item.request?.id ?? null,
          ...(item.request?.request_type === "BORROW" && {
            due_date: borrowDue(item),
          }),
        });
        successCount++;
      } catch (err) {
        failed.push(item);
        errors.push(
          `${item.device.device_name}: ${errorMessage(err, "บันทึกไม่สำเร็จ")}`,
        );
      }
    }
    // เหลือเฉพาะรายการที่ไม่สำเร็จในตาราง กดบันทึกซ้ำจะได้ไม่ชนรายการที่บันทึกไปแล้ว
    setQueue(failed);

    // อัปเดตประวัติการจับคู่ล่าสุดจาก DB
    const refreshed = await getAssignments().catch(() => latestAssignments);
    setLatestAssignments(refreshed);
    setSubmitting(false);
    setConfirmOpen(false);

    if (errors.length === 0) {
      setDueDates({});
      setSelectedEmpId(null);
      setEmpSearch("");
      setNote("");
    }
    setResult({ successCount, errors });
  };

  // ใบขอคืนที่อนุมัติแล้วและเครื่องยังไม่ถูกบันทึกคืน
  const returns = pendingReturns(returnRequests, latestAssignments);
  // เครื่องที่เลือกไว้ให้ใบเบิก/ยืมที่อนุมัติแล้วและยังไม่จับคู่ (จับคู่กับไซต์ไม่ได้)
  const reservedIds = new Set(
    requestItems(approvedRequests, employees, devices, latestAssignments, latestAssignmentByDevice).map(
      (i) => i.device.id,
    ),
  );

  return (
    <div className="space-y-5">
      <PendingReturns
        items={returns}
        onReturned={(saved) =>
          setLatestAssignments((prev) =>
            prev.map((a) => (a.id === saved.id ? saved : a)),
          )
        }
      />

      <div role="tablist" aria-label="จับคู่กับ" className="inline-flex rounded-lg border border-border bg-muted/40 p-1">
        {(
          [
            ["employee", "จับคู่กับพนักงาน"],
            ["site", "จับคู่กับไซต์งาน"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            onClick={() => setMode(value)}
            className={`rounded-md px-4 py-1.5 text-xs font-medium transition-colors ${
              mode === value
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "site" && (
        <SitePairing
          devices={devices}
          employees={employees}
          settings={settings}
          latestByDevice={latestAssignmentByDevice}
          reservedIds={reservedIds}
          onSaved={async () => setLatestAssignments(await getAssignments())}
        />
      )}

      {mode === "employee" && (
      <>
      {/* ส่วนเครื่องมือค้นหาและเลือกจับคู่ */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
        <h2 className="mb-3 text-sm font-semibold text-foreground">
          เลือกพนักงานและอุปกรณ์ที่ต้องการจับคู่
        </h2>

        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          {/* ช่องค้นหา/เลือก พนักงาน */}
          <div className="relative flex-1">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={empSearch}
                onFocus={() => {
                  setEmpDropdownOpen(true);
                  setDevDropdownOpen(false);
                }}
                onBlur={() => setEmpDropdownOpen(false)}
                onChange={(e) => {
                  setEmpSearch(e.target.value);
                  setSelectedEmpId(null);
                  setEmpDropdownOpen(true);
                }}
                placeholder="- ค้นหาชื่อ หรือ รหัสพนักงาน (เฉพาะทำงานอยู่) -"
                className="h-10 w-full rounded-lg border border-border bg-background pr-8 pl-9 text-xs text-foreground outline-none focus:border-primary"
              />
              {empSearch && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setEmpSearch("");
                    setSelectedEmpId(null);
                  }}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {empDropdownOpen && (
              <div className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-border bg-background p-1 shadow-lg">
                {activeEmployees.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-muted-foreground">
                    ไม่พบรายชื่อพนักงานที่ทำงานอยู่
                  </div>
                ) : (
                  activeEmployees.map((emp) => (
                    <button
                      key={emp.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setSelectedEmpId(emp.id);
                        setEmpSearch(
                          `${emp.employee_code} · ${emp.first_name} ${emp.last_name}`,
                        );
                        setEmpDropdownOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition-colors hover:bg-muted ${
                        selectedEmpId === emp.id
                          ? "bg-primary/10 font-semibold text-primary"
                          : "text-foreground"
                      }`}
                    >
                      <span>
                        {emp.employee_code} · {emp.first_name} {emp.last_name}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {emp.department ?? "-"}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          {/* ช่องค้นหา/เลือก อุปกรณ์ */}
          <div className="relative flex-1">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={devSearch}
                onFocus={() => {
                  setDevDropdownOpen(true);
                  setEmpDropdownOpen(false);
                }}
                onBlur={() => setDevDropdownOpen(false)}
                onChange={(e) => {
                  setDevSearch(e.target.value);
                  setSelectedDevId(null);
                  setDevDropdownOpen(true);
                }}
                placeholder="- ค้นหาชื่ออุปกรณ์, Serial หรือ TeamViewer ID -"
                className="h-10 w-full rounded-lg border border-border bg-background pr-8 pl-9 text-xs text-foreground outline-none focus:border-primary"
              />
              {devSearch && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setDevSearch("");
                    setSelectedDevId(null);
                  }}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {devDropdownOpen && (
              <div className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-border bg-background p-1 shadow-lg">
                {availableDevices.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-muted-foreground">
                    ไม่มีอุปกรณ์ว่างที่ตรงกับเงื่อนไข
                  </div>
                ) : (
                  // อุปกรณ์ใน dropdown ว่างทั้งหมด (ไม่เคยจับคู่หรือคืนแล้ว)
                  availableDevices.map((dev) => {
                    return (
                      <button
                        key={dev.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setSelectedDevId(dev.id);
                          setDevSearch(
                            `${dev.device_name} (${dev.device_type})`,
                          );
                          setDevDropdownOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition-colors hover:bg-muted ${
                          selectedDevId === dev.id
                            ? "bg-primary/10 font-semibold text-primary"
                            : "text-foreground"
                        }`}
                      >
                        <div>
                          <span className="font-medium">{dev.device_name}</span>
                          <span className="ml-2 text-muted-foreground">
                            {dev.device_type} ·{" "}
                            {[dev.brand, dev.model].filter(Boolean).join(" ")}
                          </span>
                        </div>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800">
                          ว่าง
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* ปุ่มเพิ่มรายการลงตารางด้านล่าง */}
          <button
            type="button"
            onClick={handleAddToQueue}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 text-xs font-medium text-white transition-colors hover:bg-sky-700"
          >
            <PlusIcon className="h-4 w-4" />
            <span>เพิ่ม</span>
          </button>
        </div>
      </div>

      {/* ตารางแสดงรายการที่เลือกไว้ด้านล่าง */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-foreground">
                <th className="w-14 px-4 py-3 text-center">No.</th>
                <th className="px-4 py-3">ผู้ใช้งาน (พนักงาน)</th>
                <th className="px-4 py-3">ชื่ออุปกรณ์ / ประเภท</th>
                <th className="px-4 py-3">สถานะเครื่อง</th>
                <th className="px-4 py-3">ผู้ถือครองคนล่าสุด</th>
                <th className="w-20 px-4 py-3 text-center">ลบ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-[13px]">
              {queue.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-xs text-muted-foreground"
                  >
                    ไม่มีข้อมูล !! (กรุณาเลือกพนักงานและอุปกรณ์ด้านบน แล้วกดปุ่ม `เพิ่ม`)
                  </td>
                </tr>
              ) : (
                queue.map((item, idx) => {
                  const last = item.latestAssignment;
                  const isStillHeld = last?.returned_at === null;
                  const waitingDocs = docsIncomplete(item);
                  const isAvailable =
                    item.device.status === "AVAILABLE" &&
                    !isStillHeld &&
                    !waitingDocs;
                  // มีสเปคบันทึกไว้ = เป็นคอม (ไม่เทียบชื่อประเภท เปลี่ยนชื่อในหน้า Setting ได้)
                  const isComputer = Boolean(
                    item.device.cpu || item.device.ram || item.device.vga,
                  );

                  // รวมข้อมูลติดต่อพนักงาน
                  const empContact = [
                    item.employee.location,
                    item.employee.phone,
                    item.employee.email,
                  ]
                    .filter(Boolean)
                    .join(" · ");

                  // รวมสเปกคอมพิวเตอร์ (แสดงเฉพาะเครื่องที่มีสเปค)
                  const computerSpecs = isComputer
                    ? [
                        item.device.cpu && `CPU: ${item.device.cpu}`,
                        item.device.ram && `RAM: ${item.device.ram}`,
                        item.device.vga && `VGA: ${item.device.vga}`,
                        item.device.color && `สี: ${item.device.color}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : "";

                  return (
                    <tr
                      key={item.device.id}
                      className="align-top hover:bg-muted/35"
                    >
                      <td className="px-4 py-3 text-center text-muted-foreground">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">
                          {item.employee.employee_code} ·{" "}
                          {item.employee.first_name} {item.employee.last_name}
                        </div>
                        {item.request && (
                          <span className="mt-1 inline-block rounded bg-sky-500/10 px-1.5 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                            จากใบ{REQUEST_TYPE_LABEL[item.request.request_type]}{" "}
                            {item.request.request_no}
                          </span>
                        )}
                        {item.request?.request_type === "BORROW" &&
                          item.request.return_due && (
                            <span
                              className={`mt-1 ml-1 inline-block rounded px-1.5 py-0.5 text-[11px] font-medium ${BORROW_BADGE.ok}`}
                            >
                              ยืม · กำหนดคืน {item.request.return_due}
                            </span>
                          )}
                        {item.request && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <RequestDocLinks
                              request={item.request}
                              signedOnly
                            />
                          </div>
                        )}
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          แผนก: {item.employee.department ?? "-"}
                        </div>
                        {empContact && (
                          <div className="mt-0.5 text-[11px] text-muted-foreground/80">
                            {empContact}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">
                          {item.device.device_name}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {item.device.device_type} ·{" "}
                          {[item.device.brand, item.device.model]
                            .filter(Boolean)
                            .join(" ") || "-"}
                        </div>
                        {computerSpecs && (
                          <div className="mt-1 rounded bg-muted/50 px-2 py-0.5 text-[11px] text-muted-foreground">
                            {computerSpecs}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            isAvailable
                              ? "bg-emerald-100 text-emerald-800"
                              : waitingDocs &&
                                  item.device.status === "AVAILABLE" &&
                                  !isStillHeld
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {isAvailable
                            ? "พร้อมจับคู่"
                            : isStillHeld
                              ? "ยังไม่คืนเครื่อง"
                              : item.device.status !== "AVAILABLE"
                                ? "เครื่องส่งซ่อม"
                                : "รอเอกสารครบ"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {!last ? (
                          <span className="text-muted-foreground">
                            ยังไม่เคยมีผู้ใช้งาน
                          </span>
                        ) : (
                          <div>
                            <div className="font-medium text-foreground">
                              {last.site_location
                                ? holderName(last)
                                : `${last.employee_code} · ${holderName(last)}`}
                            </div>
                            <div
                              className={
                                isStillHeld
                                  ? "font-medium text-amber-600"
                                  : "text-emerald-600"
                              }
                            >
                              {isStillHeld
                                ? `กำลังใช้งาน (เบิกเมื่อ ${last.assigned_at.slice(0, 10)})`
                                : `คืนแล้วเมื่อ ${last.returned_at?.slice(0, 10)}`}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveFromQueue(item.device.id)}
                          title="นำออกจากรายการ"
                          className="rounded-lg p-1.5 text-rose-500 transition-colors hover:bg-rose-50"
                        >
                          <Trash2Icon className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* แถบสรุปจำนวนและปุ่ม "จับคู่อุปกรณ์" ด้านล่างตาราง */}
        <div className="flex flex-col justify-between gap-3 border-t border-border bg-muted/20 px-4 py-3 sm:flex-row sm:items-center">
          <div className="text-xs text-muted-foreground">
            ทั้งหมด{" "}
            <span className="font-semibold text-foreground">
              {queue.length}
            </span>{" "}
            รายการ
            {blockedItems.length > 0 && (
              <span className="ml-2 font-medium text-rose-600">
                (มี {blockedItems.length} รายการที่ยังไม่พร้อมจับคู่ (อุปกรณ์ไม่ว่าง
                หรือเอกสารที่เซ็นยังไม่ครบ) กรุณาลบออกก่อนบันทึก)
              </span>
            )}
          </div>

          {queue.length > 0 && (
            <button
              type="button"
              disabled={blockedItems.length > 0}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-emerald-600 px-5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              จับคู่อุปกรณ์ ({queue.length} รายการ)
            </button>
          )}
        </div>
      </div>

      </>
      )}

      {/* Modal ยืนยันการจับคู่อุปกรณ์ */}
      {confirmOpen && (
        <ConfirmDialog
          tone="success"
          icon={Link2Icon}
          title="ยืนยันการจับคู่อุปกรณ์?"
          description={`บันทึกการเบิกอุปกรณ์ ${queue.length} รายการลงฐานข้อมูล`}
          subject={
            <ul className="-my-1 max-h-44 divide-y divide-border overflow-y-auto">
              {queue.map((item) => (
                <li key={item.device.id} className="py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-semibold text-foreground">
                      {item.device.device_name}
                    </span>
                    <ArrowRightIcon
                      size={14}
                      className="shrink-0 text-muted-foreground"
                    />
                    <span className="min-w-0 flex-1 truncate text-right text-muted-foreground">
                      {item.employee.first_name} {item.employee.last_name}
                    </span>
                  </div>
                  {/* ใบยืม: แก้กำหนดคืนได้ (เช่น ส่งมอบช้ากว่ากำหนด) ต้องไม่ก่อนวันที่เบิก */}
                  {item.request?.request_type === "BORROW" && (
                    <label className="mt-1.5 flex items-center justify-between gap-2 text-sky-700 dark:text-sky-300">
                      <span className="min-w-0 font-medium">
                        กำหนดคืน
                        <span className="block text-2xs font-normal text-muted-foreground">
                          ใบยืม {item.request.request_no}
                        </span>
                      </span>
                      <input
                        type="date"
                        required
                        min={assignedAt}
                        value={borrowDue(item)}
                        onChange={(e) =>
                          setDueDates((prev) => ({
                            ...prev,
                            [item.device.id]: e.target.value,
                          }))
                        }
                        className={`${inputClass("sm")} !h-8 !w-auto shrink-0`}
                      />
                    </label>
                  )}
                </li>
              ))}
            </ul>
          }
          busy={submitting}
          busyLabel="กำลังบันทึก..."
          confirmLabel={`บันทึก ${queue.length} รายการ`}
          onConfirm={handleConfirmPairing}
          onClose={() => setConfirmOpen(false)}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-foreground">
                วันที่เบิกอุปกรณ์
              </span>
              <input
                type="date"
                required
                // จับคู่ล่วงหน้าได้ไม่เกิน 30 วัน (ตรงกับ API)
                max={dayFromToday(30)}
                value={assignedAt}
                onChange={(e) => setAssignedAt(e.target.value)}
                className={inputClass()}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-foreground">
                หมายเหตุ (ใช้ร่วมกันทุกรายการ)
              </span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น เบิกใช้งานประจำตำแหน่ง"
                className={inputClass()}
              />
            </label>
          </div>
        </ConfirmDialog>
      )}

      {notice && (
        <ConfirmDialog
          tone="warning"
          title={notice.title}
          description={notice.description}
          cancelLabel={null}
          confirmLabel="ตกลง"
          onConfirm={() => setNotice(null)}
          onClose={() => setNotice(null)}
        />
      )}

      {/* หน้าต่างแจ้งผลหลังบันทึก */}
      {result && (
        <ConfirmDialog
          tone={result.errors.length === 0 ? "success" : "warning"}
          title={
            result.errors.length === 0 ? "บันทึกการจับคู่สำเร็จ" : "บันทึกได้บางรายการ"
          }
          description={
            result.errors.length === 0
              ? `บันทึกการเบิกอุปกรณ์ทั้งหมด ${result.successCount} รายการเรียบร้อยแล้ว`
              : `สำเร็จ ${result.successCount} รายการ ไม่สำเร็จ ${result.errors.length} รายการ รายการที่ไม่สำเร็จยังอยู่ในตาราง`
          }
          subject={
            result.errors.length > 0 && (
              <ul className="max-h-44 space-y-1.5 overflow-y-auto text-xs text-rose-700 dark:text-rose-300">
                {result.errors.map((msg) => (
                  <li key={msg} className="flex gap-2">
                    <XIcon size={14} className="mt-px shrink-0" />
                    <span>{msg}</span>
                  </li>
                ))}
              </ul>
            )
          }
          cancelLabel={null}
          confirmLabel="ตกลง"
          onConfirm={() => setResult(null)}
          onClose={() => setResult(null)}
        />
      )}
    </div>
  );
}
