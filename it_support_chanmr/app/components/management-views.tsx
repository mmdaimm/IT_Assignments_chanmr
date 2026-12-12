"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from "./icons";
import {
  CPU_OPTIONS,
  DEVICE_STATUS_LABELS,
  DEVICE_TYPES,
  DeviceAttachments,
  DeviceStatus,
  DeviceType,
  EMPLOYEE_DEPARTMENTS,
  EMPLOYEE_STATUS_LABELS,
  EmployeeRecord,
  EmployeeStatus,
  HARDDISK_OPTIONS,
  INVENTORY_DEVICE_TYPES,
  InventoryDevice,
  InventoryDeviceStatus,
  MOCK_DEVICES,
  MOCK_EMPLOYEES,
  MONITOR_OPTIONS,
  PAIRED_DEVICES,
  PairedDevice,
  RAM_OPTIONS,
} from "./dashboard-data";
import {
  DEVICE_STATUS_LABEL,
  DEVICE_STATUS_DOT
} from "../devices/devices-view"
import { Device } from "../../lib/api"

const PAIRED_STATUS_DOT: Record<DeviceStatus, string> = {
  active: "bg-emerald-500 ring-emerald-500/20",
  maintenance: "bg-amber-500 ring-amber-500/20",
  inactive: "bg-slate-400 ring-slate-400/20",
};

const INVENTORY_STATUS_DOT: Record<InventoryDeviceStatus, string> = {
  available: "bg-emerald-500 ring-emerald-500/20",
  assigned: "bg-sky-500 ring-sky-500/20",
  maintenance: "bg-amber-500 ring-amber-500/20",
  retired: "bg-rose-500 ring-rose-500/20",
};

const EMPLOYEE_STATUS_DOT: Record<EmployeeStatus, string> = {
  active: "bg-emerald-500 ring-emerald-500/20",
  probation: "bg-amber-500 ring-amber-500/20",
  resigned: "bg-rose-500 ring-rose-500/20",
};

type SelectOption = { value: string; label: string };

// เครื่องมือค้นหา
export function FilterToolbarCard({
  query,
  onQueryChange,
  queryPlaceholder,
  filter1,
  onFilter1Change,
  filter1DefaultLabel,
  filter1Options,
  filter2,
  onFilter2Change,
  filter2DefaultLabel,
  filter2Options,
  onSearchSubmit,
  onOpenAdd,
}: {
  query: string;
  onQueryChange: (val: string) => void;
  queryPlaceholder: string;
  filter1: string;
  onFilter1Change: (val: string) => void;
  filter1DefaultLabel: string;
  filter1Options: SelectOption[];
  filter2: string;
  onFilter2Change: (val: string) => void;
  filter2DefaultLabel: string;
  filter2Options: SelectOption[];
  onSearchSubmit: (e: React.FormEvent) => void;
  onOpenAdd?: () => void;
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-card">
      <h2 className="mb-3.5 text-sm font-semibold text-foreground">
        เครื่องมือค้นหา
      </h2>
      <form onSubmit={onSearchSubmit} className="grid gap-3 md:grid-cols-12">
        <div className="md:col-span-4">
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={queryPlaceholder}
            className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary"
          />
        </div>

        <div className="md:col-span-3">
          <select
            value={filter1}
            onChange={(e) => onFilter1Change(e.target.value)}
            className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none transition-colors focus:border-primary"
          >
            <option value="all">{filter1DefaultLabel}</option>
            {filter1Options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            value={filter2}
            onChange={(e) => onFilter2Change(e.target.value)}
            className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none transition-colors focus:border-primary"
          >
            <option value="all">{filter2DefaultLabel}</option>
            {filter2Options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 md:col-span-2 md:justify-end">
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-sky-700"
          >
            <span>ค้นหา</span>
            <SearchIcon size={14} />
          </button>

          {onOpenAdd && (
            <button
              type="button"
              onClick={onOpenAdd}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-emerald-700"
            >
              <PlusIcon size={14} />
              <span>เพิ่มข้อมูล</span>
            </button>
          )}
          {/* <button
            type="button"
            onClick={onOpenAdd}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-emerald-700"
          >
            <PlusIcon size={14} />
            <span>เพิ่มข้อมูล</span>
          </button> */}
        </div>
      </form>
    </section>
  );
}

export function TableCardShell({
  pageSize,
  onPageSizeChange,
  quickSearch,
  onQuickSearchChange,
  currentPage,
  totalPages,
  totalCount,
  onPageChange,
  children,
}: {
  pageSize: number;
  onPageSizeChange: (size: number) => void;
  quickSearch: string;
  onQuickSearchChange: (val: string) => void;
  currentPage: number;
  totalPages: number;
  totalCount: number;
  onPageChange: (page: number) => void;
  children: React.ReactNode;
}) {
  const startEntry = totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endEntry = Math.min(currentPage * pageSize, totalCount);

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>แสดงรายการ :</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="จำนวนรายการต่อหน้า"
            className="h-8 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground outline-none focus:border-primary"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>ค้นหา :</span>
          <div className="relative">
            <input
              type="text"
              value={quickSearch}
              onChange={(e) => onQuickSearchChange(e.target.value)}
              placeholder="กรองในตาราง..."
              className="h-8 w-52 rounded-md border border-border bg-background pl-2.5 pr-8 text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary"
            />
            <SearchIcon
              size={13}
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">{children}</div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 px-5 py-3.5 text-xs text-muted-foreground">
        <p>
          แสดง {startEntry} ถึง {endEntry} จากทั้งหมด {totalCount} รายการ
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeftIcon size={13} />
            <span>ก่อนหน้า</span>
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
            <button
              key={page}
              type="button"
              onClick={() => onPageChange(page)}
              className={`h-8 min-w-8 rounded-md px-2 text-xs font-medium transition-colors ${
                page === currentPage
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-background text-foreground hover:bg-muted"
              }`}
            >
              {page}
            </button>
          ))}

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>ถัดไป</span>
            <ChevronRightIcon size={13} />
          </button>
        </div>
      </div>
    </section>
  );
}

export function RowActions({
  label,
  onView,
  onEdit,
  onDelete,
}: {
  label: string;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center justify-center gap-1.5">
      <button
        type="button"
        onClick={onView}
        title="ดูรายละเอียด"
        aria-label={`ดูรายละเอียด ${label}`}
        className="flex h-7 w-7 items-center justify-center rounded-md text-sky-500 transition-colors hover:bg-sky-500/10"
      >
        <SearchIcon size={14} />
      </button>
      <button
        type="button"
        onClick={onEdit}
        title="แก้ไขข้อมูล"
        aria-label={`แก้ไข ${label}`}
        className="flex h-7 w-7 items-center justify-center rounded-md text-amber-500 transition-colors hover:bg-amber-500/10"
      >
        <PencilIcon size={14} />
      </button>
      <button
        type="button"
        onClick={onDelete}
        title="ลบรายการ"
        aria-label={`ลบ ${label}`}
        className="flex h-7 w-7 items-center justify-center rounded-md text-rose-500 transition-colors hover:bg-rose-500/10"
      >
        <Trash2Icon size={14} />
      </button>
    </div>
  );
}

export function ModalShell({
  title,
  onClose,
  maxWidth = "max-w-md",
  children,
}: {
  title: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} rounded-xl border border-border bg-card p-5 shadow-dropdown`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="ปิดหน้าต่าง"
          >
            <XIcon size={16} />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* 1. หน้าหลัก: รายการอุปกรณ์ที่จับคู่กับพนักงาน                              */
/* ========================================================================== */

export function PairedDevicesView() {
  const [devices, setDevices] = useState<PairedDevice[]>(PAIRED_DEVICES);
  const [toolbarQuery, setToolbarQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [applied, setApplied] = useState({
    query: "",
    type: "all",
    status: "all",
  });
  const [quickSearch, setQuickSearch] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [viewing, setViewing] = useState<PairedDevice | null>(null);
  const [editing, setEditing] = useState<PairedDevice | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const [serialNo, setSerialNo] = useState("");
  const [assetCode, setAssetCode] = useState("");
  const [employeeName, setEmployeeName] = useState("");
  const [department, setDepartment] = useState("");
  const [deviceType, setDeviceType] = useState<DeviceType>("Notebook");
  const [status, setStatus] = useState<DeviceStatus>("active");

  const filtered = useMemo(() => {
    const q1 = applied.query.trim().toLowerCase();
    const q2 = quickSearch.trim().toLowerCase();
    return devices.filter((item) => {
      if (applied.type !== "all" && item.deviceType !== applied.type)
        return false;
      if (applied.status !== "all" && item.status !== applied.status)
        return false;
      const text =
        `${item.serialNo} / ${item.assetCode} / ${item.employeeName} ${item.department} ${item.deviceType}`.toLowerCase();
      if (q1 && !text.includes(q1)) return false;
      if (q2 && !text.includes(q2)) return false;
      return true;
    });
  }, [devices, applied, quickSearch]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize]
  );

  const openAdd = () => {
    setSerialNo("");
    setAssetCode("");
    setEmployeeName("");
    setDepartment("");
    setDeviceType("Notebook");
    setStatus("active");
    setAddOpen(true);
  };

  const openEdit = (d: PairedDevice) => {
    setSerialNo(d.serialNo);
    setAssetCode(d.assetCode);
    setEmployeeName(d.employeeName);
    setDepartment(d.department);
    setDeviceType(d.deviceType);
    setStatus(d.status);
    setEditing(d);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialNo.trim() || !assetCode.trim() || !employeeName.trim()) return;
    if (editing) {
      setDevices((prev) =>
        prev.map((d) =>
          d.id === editing.id
            ? {
                ...d,
                serialNo: serialNo.trim(),
                assetCode: assetCode.trim(),
                employeeName: employeeName.trim(),
                department: department.trim() || "ทั่วไป",
                deviceType,
                status,
              }
            : d
        )
      );
      setEditing(null);
    } else {
      const nextId =
        devices.length > 0 ? Math.max(...devices.map((d) => d.id)) + 1 : 1;
      setDevices((prev) => [
        {
          id: nextId,
          serialNo: serialNo.trim(),
          assetCode: assetCode.trim(),
          employeeName: employeeName.trim(),
          department: department.trim() || "ทั่วไป",
          deviceType,
          status,
        },
        ...prev,
      ]);
      setAddOpen(false);
      setCurrentPage(1);
    }
  };

  return (
    <>
      <FilterToolbarCard
        query={toolbarQuery}
        onQueryChange={setToolbarQuery}
        queryPlaceholder="ค้นหา เลขที่ หรือ ชื่อผู้ใช้งาน"
        filter1={typeFilter}
        onFilter1Change={setTypeFilter}
        filter1DefaultLabel="- ประเภท -"
        filter1Options={DEVICE_TYPES.map((t) => ({ value: t, label: t }))}
        filter2={statusFilter}
        onFilter2Change={setStatusFilter}
        filter2DefaultLabel="- สถานะการใช้งาน -"
        filter2Options={[
          { value: "active", label: "กำลังใช้งาน" },
          { value: "maintenance", label: "ส่งซ่อม" },
          { value: "inactive", label: "ไม่ได้ใช้งาน" },
        ]}
        onSearchSubmit={(e) => {
          e.preventDefault();
          setApplied({
            query: toolbarQuery,
            type: typeFilter,
            status: statusFilter,
          });
          setCurrentPage(1);
        }}
        onOpenAdd={openAdd}
      />

      <TableCardShell
        pageSize={pageSize}
        onPageSizeChange={(s) => {
          setPageSize(s);
          setCurrentPage(1);
        }}
        quickSearch={quickSearch}
        onQuickSearchChange={(v) => {
          setQuickSearch(v);
          setCurrentPage(1);
        }}
        currentPage={safePage}
        totalPages={totalPages}
        totalCount={filtered.length}
        onPageChange={setCurrentPage}
      >
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-foreground">
              <th className="w-16 px-4 py-3 text-center">No.</th>
              <th className="px-4 py-3">ชื่อรายการ</th>
              <th className="w-44 px-4 py-3">ประเภท</th>
              <th className="w-28 px-4 py-3 text-center">สถานะ</th>
              <th className="w-32 px-4 py-3 text-center">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70 text-[13px]">
            {paginated.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-10 text-center text-xs text-muted-foreground"
                >
                  ไม่พบข้อมูลอุปกรณ์ที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              paginated.map((item, idx) => (
                <tr
                  key={item.id}
                  className="transition-colors hover:bg-muted/35"
                >
                  <td className="px-4 py-3 text-center text-muted-foreground">
                    {(safePage - 1) * pageSize + idx + 1}
                  </td>
                  <td className="px-4 py-3 font-medium text-foreground">
                    {item.serialNo} / {item.assetCode} / {item.employeeName}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {item.deviceType}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      title={DEVICE_STATUS_LABELS[item.status]}
                      className={`inline-block h-3.5 w-3.5 rounded-full ring-4 ${
                        PAIRED_STATUS_DOT[item.status]
                      }`}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <RowActions
                      label={item.assetCode}
                      onView={() => setViewing(item)}
                      onEdit={() => openEdit(item)}
                      onDelete={() =>
                        setDevices((prev) =>
                          prev.filter((d) => d.id !== item.id)
                        )
                      }
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </TableCardShell>

      {viewing && (
        <ModalShell
          title="รายละเอียดการจับคู่อุปกรณ์"
          onClose={() => setViewing(null)}
        >
          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Serial / Model:</dt>
              <dd className="font-semibold text-foreground">
                {viewing.serialNo}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">รหัสพนักงาน:</dt>
              <dd className="font-semibold text-foreground">
                {viewing.assetCode}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">ผู้ถือครอง:</dt>
              <dd className="font-semibold text-foreground">
                {viewing.employeeName}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">แผนก:</dt>
              <dd className="text-foreground">{viewing.department}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">ประเภทอุปกรณ์:</dt>
              <dd className="text-foreground">{viewing.deviceType}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">สถานะ:</dt>
              <dd className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full ${
                    PAIRED_STATUS_DOT[viewing.status]
                  }`}
                />
                {DEVICE_STATUS_LABELS[viewing.status]}
              </dd>
            </div>
          </dl>
        </ModalShell>
      )}

      {(addOpen || editing) && (
        <ModalShell
          title={
            editing ? "แก้ไขข้อมูลจับคู่อุปกรณ์" : "เพิ่มข้อมูลจับคู่อุปกรณ์"
          }
          onClose={() => {
            setAddOpen(false);
            setEditing(null);
          }}
        >
          <form onSubmit={handleSave} className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-medium text-foreground">
                Serial / Model
              </label>
              <input
                type="text"
                required
                value={serialNo}
                onChange={(e) => setSerialNo(e.target.value)}
                placeholder="เช่น DR79PY3"
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground outline-none focus:border-primary"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  รหัสพนักงาน
                </label>
                <input
                  type="text"
                  required
                  value={assetCode}
                  onChange={(e) => setAssetCode(e.target.value)}
                  placeholder="เช่น CMR1545"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  ชื่อพนักงาน
                </label>
                <input
                  type="text"
                  required
                  value={employeeName}
                  onChange={(e) => setEmployeeName(e.target.value)}
                  placeholder="เช่น สายธาร"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground outline-none focus:border-primary"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  ประเภท
                </label>
                <select
                  value={deviceType}
                  onChange={(e) => setDeviceType(e.target.value as DeviceType)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-foreground outline-none focus:border-primary"
                >
                  {DEVICE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  สถานะ
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as DeviceStatus)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-foreground outline-none focus:border-primary"
                >
                  <option value="active">กำลังใช้งาน</option>
                  <option value="maintenance">ส่งซ่อม</option>
                  <option value="inactive">ไม่ได้ใช้งาน</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium text-foreground">
                แผนก
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="เช่น IT Support"
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground outline-none focus:border-primary"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAddOpen(false);
                  setEditing(null);
                }}
                className="h-9 rounded-lg border border-border px-3.5 font-medium text-foreground hover:bg-muted"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="h-9 rounded-lg bg-primary px-4 font-medium text-primary-foreground hover:opacity-90"
              >
                บันทึกข้อมูล
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </>
  );
}

/* ========================================================================== */
/* Attachment Field Helper for Add/Edit Device Form                           */
/* ========================================================================== */

export const ATTACHMENT_SLOTS: {
  key: keyof DeviceAttachments;
  label: string;
}[] = [
  { key: "requisitionForm", label: "รูปใบเบิกอุปกรณ์" },
  { key: "receiptForm", label: "รูปใบรับอุปกรณ์" },
  { key: "devicePhoto1", label: "รูปอุปกรณ์" },
  { key: "devicePhoto2", label: "รูปอุปกรณ์" },
  { key: "devicePhoto3", label: "รูปอุปกรณ์" },
];

export function AttachmentUploadSlot({
  label,
  fileName,
  onSelectFile,
  onClearFile,
}: {
  label: string;
  fileName?: string;
  onSelectFile: (name: string) => void;
  onClearFile: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [sizeError, setSizeError] = useState("");

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setSizeError("ไฟล์มีขนาดเกิน 5 MB");
      e.target.value = "";
      return;
    }
    setSizeError("");
    onSelectFile(file.name);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-foreground">{label}</span>
        <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-500 dark:bg-rose-500/10">
          *รูปภาพควรมีขนาดไม่เกิน 5 MB
        </span>
      </div>
      <div className="flex overflow-hidden rounded-lg border border-border bg-background">
        <input
          type="text"
          readOnly
          value={fileName ?? ""}
          placeholder="ยังไม่ได้เลือกไฟล์"
          className="h-9 min-w-0 flex-1 bg-transparent px-3 text-xs text-foreground outline-none placeholder:text-muted-foreground/60"
        />
        {fileName && (
          <button
            type="button"
            onClick={() => {
              onClearFile();
              if (inputRef.current) inputRef.current.value = "";
            }}
            className="px-2 text-muted-foreground hover:text-rose-500"
            title="ล้างไฟล์"
            aria-label={`ล้างไฟล์ ${label}`}
          >
            <XIcon size={13} />
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="h-9 shrink-0 border-l border-border bg-muted px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-muted/80"
        >
          อัพโหลดไฟล์
        </button>
      </div>
      {sizeError && <p className="text-[11px] text-rose-500">{sizeError}</p>}
    </div>
  );
}
