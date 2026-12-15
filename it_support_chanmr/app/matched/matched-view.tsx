"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import {
  type DeviceAssignmentRow,
  Device,
  Employee,
  type SettingOption,
  updateAssignment,
} from "@/lib/api";
import {
  TableCardShell,
  FilterToolbarCard,
  RowActions,
} from "../components/management-views";
import { ConfirmDialog, DialogSubject } from "../components/confirm-dialog";
import {
  BriefcaseIcon,
  CalendarIcon,
  FileTextIcon,
  HashIcon,
  LaptopIcon,
  LayersIcon,
  Link2Icon,
  Undo2Icon,
  UserIcon,
} from "../components/icons";
import { DetailDialog } from "../components/detail-dialog";
import {
  DEVICE_ASSIGNMENT_ROW_EMPTY_FORM,
  DeviceAssignmentRowForm,
  optionValues,
} from "@/lib/constants";

const toForm = (d: DeviceAssignmentRow): DeviceAssignmentRowForm => ({
  device_id: d.device_id,
  employee_id: d.employee_id,
  assigned_at: d.assigned_at,
  returned_at: d.returned_at ?? "",
  note: d.note ?? "",
  device_name: d.device_name,
  device_type: d.device_type,
  brand: d.brand ?? "",
  model: d.model ?? "",
  serial_number: d.serial_number ?? "",
  teamview_id: d.teamview_id ?? "",

  employee_code: d.employee_code,
  first_name: d.first_name,
  last_name: d.last_name,
  department: d.department ?? "",
});

export function MatchedView({
  deviceAssign = [],
  devices = [],
  employees = [],
  hideEdit = false,
  settings = [],
}: {
  deviceAssign?: DeviceAssignmentRow[];
  devices?: Device[];
  employees?: Employee[];
  hideEdit?: boolean;
  settings?: SettingOption[];
}) {
  const [formMode, setFormMode] = useState<"list" | "add" | "edit">("list");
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
  const [form, setForm] = useState<DeviceAssignmentRowForm>(
    DEVICE_ASSIGNMENT_ROW_EMPTY_FORM,
  );
  const [returning, setReturning] = useState<DeviceAssignmentRow | null>(null);
  const [returnDate, setReturnDate] = useState("");
  const [returnBusy, setReturnBusy] = useState(false);
  const [returnError, setReturnError] = useState<string | null>(null);
  const field = (name: keyof DeviceAssignmentRowForm) => ({
    value: form[name] === "" ? "" : String(form[name]),
    onChange: (
      e: ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) => {
      const val = e.target.value;
      // ถ้าเป็นช่อง ID ให้เก็บเป็นตัวเลข (หรือ '' ถ้าเลือกค่าว่าง)
      const parsed =
        (name === "device_id" || name === "employee_id") && val !== ""
          ? Number(val)
          : val;
      setForm((f) => ({ ...f, [name]: parsed }));
    },
  });

  // เริ่มจากข้อมูลที่โหลดมาจาก server แล้วแก้ใน state นี้ทุกครั้งที่บันทึกคืน
  const [listAssignments, setListAssignments] =
    useState<DeviceAssignmentRow[]>(deviceAssign);
  const filtered = useMemo(() => {
    const qs = [applied.query, quickSearch]
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const typeFilter = applied.type.trim().toUpperCase();
    const statusFilter = applied.status.trim().toUpperCase();

    return listAssignments.filter((d) => {
      if (
        typeFilter &&
        typeFilter !== "ALL" &&
        d.device_type.toUpperCase() !== typeFilter
      )
        return false;
      const rowStatus = d.returned_at === null ? "ACTIVE" : "RETURNED";
      if (statusFilter && statusFilter !== "ALL" && rowStatus !== statusFilter)
        return false;

      const text = [
        d.device_name,
        d.serial_number,
        d.teamview_id,
        d.teamview_id?.replace(/\s+/g, ""),
        d.brand,
        d.model,
        d.device_type,
        d.employee_code,
        d.first_name,
        d.last_name,
        d.note,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return qs.every((q) => text.includes(q));
    });
  }, [listAssignments, applied, quickSearch]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );
  const [viewing, setViewing] = useState<DeviceAssignmentRow | null>(null);
  const handleReturn = async () => {
    if (!returning || !returnDate) return;
    setReturnBusy(true);
    setReturnError(null);

    let saved: DeviceAssignmentRow;
    try {
      saved = await updateAssignment(returning.id, { returned_at: returnDate });
    } catch (err) {
      setReturnError(
        err instanceof Error ? err.message : "บันทึกการคืนอุปกรณ์ไม่สำเร็จ",
      );
      setReturnBusy(false);
      return;
    }

    // API คืนแถวที่อัปเดตครบทุกคอลัมน์แล้ว จึงแทนที่แถวเดิมได้เลย
    setListAssignments((prev) =>
      prev.map((row) => (row.id === saved.id ? saved : row)),
    );
    setReturnBusy(false);
    setReturning(null);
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
        filter1Options={optionValues(settings, "DEVICE_TYPE").map((t) => ({
          value: t,
          label: t,
        }))}
        filter2={statusFilter}
        onFilter2Change={setStatusFilter}
        filter2DefaultLabel="- สถานะการใช้งาน -"
        filter2Options={[
          { value: "ACTIVE", label: "กำลังใช้งาน" },
          { value: "RETURNED", label: "คืนแล้ว" },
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
              <th className="px-4 py-3">ชื่ออุปกรณ์</th>
              <th className="px-4 py-3">รหัสพนักงาน</th>
              <th className="px-4 py-3">ชื่อพนักงาน</th>
              <th className="w-44 px-4 py-3">ประเภท</th>
              <th className="w-28 px-4 py-3 text-center">สถานะ</th>
              <th className="w-32 px-4 py-3 text-center">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70 text-[13px]">
            {paginated.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-10 text-center text-xs text-muted-foreground"
                >
                  ไม่พบข้อมูลอุปกรณ์ที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              paginated.map((item, idx) => {
                const deviceName = item.device_name;
                const employeeFullName = `${item.first_name} ${item.last_name}`;
                const isActive = item.returned_at === null;
                return (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-muted/35"
                  >
                    <td className="px-4 py-3 text-center text-muted-foreground">
                      {(safePage - 1) * pageSize + idx + 1}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {deviceName}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {item.employee_code}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {employeeFullName}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {item.device_type}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        title={
                          isActive ? "กำลังใช้งาน" : `คืนแล้ว (${item.returned_at})`
                        }
                        className={`inline-block h-3.5 w-3.5 rounded-full ring-4 ${
                          isActive
                            ? "bg-emerald-500 ring-emerald-500/20"
                            : "bg-slate-400 ring-slate-400/20"
                        }`}
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <RowActions
                        label={`${deviceName} - ${employeeFullName}`}
                        onView={() => setViewing(item)}
                        // คืนแล้วไม่ต้องมีปุ่มลบ กันบันทึกวันที่คืนทับของเดิม
                        onDelete={
                          isActive
                            ? () => {
                                setReturnDate(
                                  new Date().toLocaleDateString("en-CA"),
                                );
                                setReturnError(null);
                                setReturning(item);
                              }
                            : undefined
                        }
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </TableCardShell>
      {viewing && (
        <DetailDialog
          accent="emerald"
          avatar={<Link2Icon size={28} />}
          title={viewing.device_name}
          subtitle={`${viewing.first_name} ${viewing.last_name} · ${viewing.employee_code}`}
          status={
            viewing.returned_at === null
              ? { label: "กำลังใช้งาน", dot: "bg-emerald-500" }
              : { label: "คืนแล้ว", dot: "bg-slate-400" }
          }
          sections={[
            {
              title: "การเบิก-คืน",
              fields: [
                { label: "วันที่เบิก", value: viewing.assigned_at, icon: CalendarIcon },
                {
                  label: "วันที่คืน",
                  value: viewing.returned_at ?? (
                    <span className="font-normal text-emerald-600 dark:text-emerald-400">
                      ยังไม่คืน
                    </span>
                  ),
                  icon: Undo2Icon,
                },
                { label: "หมายเหตุ", value: viewing.note, icon: FileTextIcon, wide: true },
              ],
            },
            {
              title: "อุปกรณ์",
              fields: [
                { label: "ชื่ออุปกรณ์", value: viewing.device_name, icon: LaptopIcon },
                { label: "ประเภท", value: viewing.device_type, icon: LayersIcon },
                {
                  label: "ยี่ห้อ / รุ่น",
                  value: [viewing.brand, viewing.model].filter(Boolean).join(" "),
                  icon: BriefcaseIcon,
                },
                {
                  label: "Serial Number",
                  value: viewing.serial_number && (
                    <span className="font-mono">{viewing.serial_number}</span>
                  ),
                  icon: HashIcon,
                },
              ],
            },
            {
              title: "ผู้ถือครอง",
              fields: [
                {
                  label: "ชื่อ-นามสกุล",
                  value: `${viewing.first_name} ${viewing.last_name}`,
                  icon: UserIcon,
                },
                { label: "รหัสพนักงาน", value: viewing.employee_code, icon: HashIcon },
                { label: "แผนก", value: viewing.department, icon: BriefcaseIcon, wide: true },
              ],
            },
          ]}
          onClose={() => setViewing(null)}
        />
      )}
      {returning && (
        <ConfirmDialog
          tone="info"
          icon={Undo2Icon}
          title="บันทึกคืนอุปกรณ์?"
          description="อุปกรณ์จะกลับมาพร้อมให้เบิกใช้งานได้อีกครั้ง"
          subject={
            <div className="space-y-3">
              <DialogSubject
                badge={returning.device_type.slice(0, 2)}
                title={returning.device_name}
                subtitle={[returning.device_type, returning.serial_number]
                  .filter(Boolean)
                  .join(" · ")}
              />
              <div className="border-t border-border pt-3">
                <DialogSubject
                  badge={returning.first_name.slice(0, 1)}
                  title={`${returning.first_name} ${returning.last_name}`}
                  subtitle={`ผู้ถือครอง · ${returning.employee_code} · เบิกเมื่อ ${returning.assigned_at}`}
                />
              </div>
            </div>
          }
          error={returnError}
          busy={returnBusy}
          busyLabel="กำลังบันทึก..."
          confirmLabel="บันทึกคืน"
          onConfirm={handleReturn}
          onClose={() => setReturning(null)}
        >
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">
              วันที่คืน
            </span>
            <input
              type="date"
              required
              min={returning.assigned_at}
              value={returnDate}
              onChange={(e) => setReturnDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-background px-3 text-[13px] text-foreground outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-500/15"
            />
          </label>
        </ConfirmDialog>
      )}
    </>
  );
}
