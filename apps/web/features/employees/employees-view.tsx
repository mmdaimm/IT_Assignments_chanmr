"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  type Employee,
  type EmployeeInput,
  type SettingOption,
  type HeldDevice,
  createEmployee,
  deleteEmployee,
  getEmployee,
  getEmployees,
  importEmployees,
  unlinkEmployeeLine,
  updateEmployee,
} from "@/lib/api";
import {
  TableCardShell,
  FilterToolbarCard,
  ModalShell,
  RowActions,
} from "@/components/ui/management-views";
import {
  ConfirmDialog,
  DialogSubject,
  StatusTransition,
} from "@/components/ui/confirm-dialog";
import {
  AlertTriangleIcon,
  BriefcaseIcon,
  HashIcon,
  LaptopIcon,
  Link2Icon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  UserIcon,
  UserMinusIcon,
  type IconProps,
} from "@/components/ui/icons";
import { DetailDialog, DetailEmpty } from "@/components/ui/detail-dialog";
import {
  Field,
  FormError,
  SelectInput,
  TextInput,
} from "@/components/ui/form-fields";
import { useLoader, useServerState, useTableList } from "@/hooks";
import { downloadXlsx, oldestFirst } from "@/lib/xlsx";
import { EMPLOYEE_EXPORT_COLUMNS } from "@/lib/export-columns";
import { StatusBadge } from "@/components/ui/status-badge";
import { EMPLOYEE_IMPORT_COLUMNS, parseEmployees } from "@/lib/import";
import { ImportDialog } from "@/components/ui/import-dialog";
import {
  EMPLOYEE_STATUS_BADGE,
  EMPLOYEE_STATUS_DOT,
  EMPLOYEE_STATUS_LABEL,
  closedOptionValues,
  optionValues,
  withCurrent,
} from "@/lib/constants";
import { BorrowBadge } from "@/components/ui/borrow-badge";
import { errorMessage, nullIfBlank } from "@/lib/utils";

/** ตัวกรองสถานะพิเศษ: คนที่ยังทำงานอยู่แต่สถานที่ปิดโครงการแล้ว */
const MOVE_FILTER = "MOVE";

type EmployeeForm = {
  employee_code: string;
  first_name: string;
  last_name: string;
  department: string;
  location: string;
  phone: string;
  email: string;
  status: Employee["status"];
};

const EMPTY_FORM: EmployeeForm = {
  employee_code: "",
  first_name: "",
  last_name: "",
  department: "",
  location: "",
  phone: "",
  email: "",
  status: "ACTIVE",
};

const toForm = (e: Employee): EmployeeForm => ({
  employee_code: e.employee_code,
  first_name: e.first_name,
  last_name: e.last_name,
  department: e.department ?? "",
  location: e.location ?? "",
  phone: e.phone ?? "",
  email: e.email ?? "",
  status: e.status,
});

const toPayload = (f: EmployeeForm): EmployeeInput => ({
  employee_code: f.employee_code.trim(),
  first_name: f.first_name.trim(),
  last_name: f.last_name.trim(),
  department: nullIfBlank(f.department),
  location: nullIfBlank(f.location),
  phone: nullIfBlank(f.phone),
  email: nullIfBlank(f.email),
  status: f.status,
});

export function EmployeesView({
  employees,
  settings,
  canManage,
}: {
  employees: Employee[];
  settings: SettingOption[];
  /** แผนก IT เท่านั้น: แผนกอื่นไม่เห็นปุ่มเพิ่ม/แก้ไข/ลบ (ดูรายละเอียดได้อย่างเดียว) */
  canManage: boolean;
}) {
  const departments = optionValues(settings, "DEPARTMENT");
  const locations = optionValues(settings, "LOCATION");
  // สถานที่ที่ปิดโครงการแล้ว: คนที่ยังทำงานอยู่ต้องย้ายสถานที่ (คนที่ลาออกคงสถานที่เดิมไว้เป็นประวัติ)
  const closedLocations = new Set(closedOptionValues(settings, "LOCATION"));
  const needsMove = (e: Employee) =>
    e.status === "ACTIVE" && !!e.location && closedLocations.has(e.location);

  // เริ่มจากข้อมูลที่โหลดมาจาก server แล้วแก้ใน state นี้หลังบันทึกทุกครั้ง
  const [list, setList] = useServerState(employees);
  const table = useTableList(list, {
    searchText: (e) => [
      e.employee_code,
      e.first_name,
      e.last_name,
      e.department,
      e.location,
      e.phone,
      e.email,
    ],
    filter1: (e, dept) => (e.department ?? "").trim() === dept,
    filter2: (e, status) => (status === MOVE_FILTER ? needsMove(e) : e.status === status),
    // ใหม่/เก่า ตามลำดับที่เพิ่มเข้าระบบ
    sortBy: (e) => [e.id],
    // ทำงานอยู่ขึ้นก่อนออกแล้วเสมอ ไม่ว่าจะเรียงแบบไหน
    groupBy: (e) => (e.status === "ACTIVE" ? 0 : 1),
  });

  // ดูรายละเอียด + อุปกรณ์ที่ถืออยู่
  const [viewing, setViewing] = useState<Employee | null>(null);
  const [heldDevices, loadHeldDevices] = useLoader<HeldDevice[]>();
  const openView = (emp: Employee) => {
    setViewing(emp);
    loadHeldDevices(async () => (await getEmployee(emp.id)).devices);
  };

  // ฟอร์มเพิ่ม/แก้ไข (editing = null คือเพิ่มใหม่)
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState<EmployeeForm>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const field = (name: keyof EmployeeForm) => ({
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [name]: e.target.value })),
  });

  const fullName = `${form.first_name.trim()} ${form.last_name.trim()}`.trim();
  const canSave = Boolean(
    form.employee_code.trim() &&
    form.first_name.trim() &&
    form.last_name.trim(),
  );

  const openForm = (emp: Employee | null) => {
    setEditing(emp);
    setForm(emp ? toForm(emp) : EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  };
  const closeForm = () => setFormOpen(false);

  const [importing, setImporting] = useState(false);

  const router = useRouter();
  // เพิ่งเปลี่ยนเป็นออกแล้วทั้งที่ยังถืออุปกรณ์: ชวนไปออกใบคืนแทน (เก็บหลักฐานการคืนที่เซ็นรับ)
  const [leaver, setLeaver] = useState<Employee | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = toPayload(form);
    if (!payload.employee_code || !payload.first_name || !payload.last_name)
      return;

    setSaving(true);
    try {
      if (editing) {
        const saved = await updateEmployee(editing.id, payload);
        // API ไม่ส่ง device_count กลับมา จึงคงค่าเดิมไว้
        setList((prev) =>
          prev.map((emp) =>
            emp.id === editing.id ? { ...emp, ...saved } : emp,
          ),
        );
        if (editing.status === "ACTIVE" && saved.status === "INACTIVE" && editing.device_count > 0) {
          setLeaver(editing);
        }
      } else {
        const saved = await createEmployee(payload);
        setList((prev) => [
          { device_count: 0, ...saved, line_linked: false },
          ...prev,
        ]);
        table.resetPage();
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(errorMessage(err, "บันทึกข้อมูลไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  };

  // ยกเลิกการผูก LINE: พนักงานต้องผูกใหม่ตอน log in ครั้งถัดไป (เช่น เปลี่ยนบัญชี LINE)
  const [unlinking, setUnlinking] = useState<Employee | null>(null);
  const [unlinkBusy, setUnlinkBusy] = useState(false);
  const [unlinkError, setUnlinkError] = useState<string | null>(null);
  const openUnlink = (emp: Employee) => {
    setUnlinkError(null);
    setUnlinking(emp);
  };
  const handleUnlink = async () => {
    if (!unlinking) return;
    setUnlinkBusy(true);
    setUnlinkError(null);
    try {
      await unlinkEmployeeLine(unlinking.id);
      const update = (emp: Employee) =>
        emp.id === unlinking.id ? { ...emp, line_linked: false } : emp;
      setList((prev) => prev.map(update));
      setViewing((v) => v && update(v));
      setEditing((v) => v && update(v));
      setUnlinking(null);
    } catch (err) {
      setUnlinkError(errorMessage(err, "ยกเลิกการผูกไม่สำเร็จ"));
    } finally {
      setUnlinkBusy(false);
    }
  };

  // พนักงานที่ทำงานอยู่: กดลบ = เปลี่ยนสถานะเป็นออกแล้ว (ไม่คืนอุปกรณ์อัตโนมัติ)
  // พนักงานที่ออกแล้ว: กดลบ = ลบออกจาก DB (API ไม่ให้ลบถ้ามีประวัติการเบิก)
  const [deleting, setDeleting] = useState<Employee | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const isHardDelete = deleting?.status === "INACTIVE";

  const openDelete = (emp: Employee) => {
    setDeleteError(null);
    setDeleting(emp);
  };
  const closeDelete = () => {
    if (!deleteBusy) setDeleting(null);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      if (isHardDelete) {
        await deleteEmployee(deleting.id);
        setList((prev) => prev.filter((emp) => emp.id !== deleting.id));
      } else {
        await updateEmployee(deleting.id, { status: "INACTIVE" });
        setList((prev) =>
          prev.map((emp) =>
            emp.id === deleting.id ? { ...emp, status: "INACTIVE" } : emp,
          ),
        );
        if (deleting.device_count > 0) setLeaver(deleting);
      }
      setDeleting(null);
    } catch (err) {
      setDeleteError(errorMessage(err, "ดำเนินการไม่สำเร็จ"));
    } finally {
      setDeleteBusy(false);
    }
  };

  const moveCount = list.filter(needsMove).length;

  return (
    <>
      {canManage && moveCount > 0 && table.toolbar.filter2 !== MOVE_FILTER && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangleIcon size={16} className="shrink-0" />
          <span className="flex-1">
            มีพนักงานที่ยังทำงานอยู่ {moveCount} คน อยู่ในสถานที่ที่ปิดโครงการแล้ว
            กรุณาแก้ไขสถานที่ทำงานใหม่
          </span>
          <button
            type="button"
            onClick={() => table.applyFilter2(MOVE_FILTER)}
            className="h-8 rounded-lg border border-amber-500/40 bg-card px-3 font-medium text-amber-800 transition-colors hover:bg-amber-500/10 dark:text-amber-300"
          >
            ดูรายชื่อ
          </button>
        </div>
      )}
      <FilterToolbarCard
        {...table.toolbar}
        queryPlaceholder="ค้นหา รหัสพนักงาน, ชื่อ-นามสกุล หรือ ตำแหน่ง"
        filter1DefaultLabel="- แผนก -"
        filter1Options={departments.map((d) => ({ value: d, label: d }))}
        filter2DefaultLabel="- สถานะพนักงาน -"
        filter2Options={[
          { value: "ACTIVE", label: "ปฏิบัติงาน" },
          { value: "INACTIVE", label: "ลาออก" },
          { value: MOVE_FILTER, label: "อยู่สถานที่ที่ปิดแล้ว" },
        ]}
        onOpenAdd={canManage ? () => openForm(null) : undefined}
        onImport={canManage ? () => setImporting(true) : undefined}
        // ส่งออกได้เฉพาะ IT (มีเบอร์โทร/อีเมลของทุกคน)
        onExport={
          canManage
            ? () =>
                downloadXlsx(
                  "รายชื่อพนักงาน",
                  EMPLOYEE_EXPORT_COLUMNS,
                  oldestFirst(table.allRows),
                )
            : undefined
        }
      />

      {importing && (
        <ImportDialog
          noun="พนักงาน"
          unit="คน"
          columns={EMPLOYEE_IMPORT_COLUMNS}
          parse={(sheet) => parseEmployees(sheet, settings, list)}
          save={async (rows) => {
            const done = await importEmployees(rows);
            // บันทึกแล้ว: โหลดรายการใหม่ไม่ได้ ไม่ถือว่านำเข้าล้มเหลว
            await getEmployees().then(setList, () => undefined);
            table.resetPage();
            return done;
          }}
          onClose={() => setImporting(false)}
        />
      )}

      <TableCardShell {...table.table}>
        <table className="w-full min-w-[960px] border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-foreground">
              <th className="w-14 px-4 py-3 text-center">No.</th>
              <th className="w-28 px-4 py-3">รหัส</th>
              <th className="px-4 py-3">ชื่อพนักงาน</th>
              <th className="w-44 px-4 py-3">สถานที่</th>
              <th className="w-60 px-4 py-3">ติดต่อ</th>
              <th className="w-32 px-4 py-3 text-center">สถานะ</th>
              <th className="w-28 px-4 py-3 text-center">อุปกรณ์ที่ถือ</th>
              <th className="w-32 px-4 py-3 text-center">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70 text-[13px]">
            {table.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-10 text-center text-xs text-muted-foreground"
                >
                  ไม่พบข้อมูลพนักงานที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              table.rows.map((e, idx) => (
                <tr key={e.id} className="transition-colors hover:bg-muted/35">
                  <td className="px-4 py-3 text-center text-muted-foreground">
                    {table.rowNumber(idx)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                    {e.employee_code}
                  </td>
                  <td className="px-4 py-3">
                    <span className="block font-medium text-foreground">
                      {e.first_name} {e.last_name}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {e.department ?? "-"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {e.location ?? "-"}
                    {needsMove(e) && (
                      <span className="mt-0.5 block w-fit whitespace-nowrap rounded bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        ปิดโครงการแล้ว
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {e.phone || e.email ? (
                      <>
                        {e.phone && <span className="block">{e.phone}</span>}
                        {e.email && <span className="block break-all">{e.email}</span>}
                      </>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <StatusBadge
                      label={EMPLOYEE_STATUS_LABEL[e.status]}
                      tone={EMPLOYEE_STATUS_BADGE[e.status]}
                    />
                  </td>
                  <td className="px-4 py-3 text-center">{e.device_count} ชิ้น</td>
                  <td className="px-4 py-3">
                    <RowActions
                      label={e.employee_code}
                      onView={() => openView(e)}
                      onEdit={canManage ? () => openForm(e) : undefined}
                      onDelete={canManage ? () => openDelete(e) : undefined}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </TableCardShell>

      {viewing && (
        <DetailDialog
          accent="indigo"
          avatar={viewing.first_name.slice(0, 1)}
          title={`${viewing.first_name} ${viewing.last_name}`}
          subtitle={[viewing.employee_code, viewing.department]
            .filter(Boolean)
            .join(" · ")}
          status={{
            label: EMPLOYEE_STATUS_LABEL[viewing.status],
            dot: EMPLOYEE_STATUS_DOT[viewing.status],
          }}
          sections={[
            {
              title: "ข้อมูลพนักงาน",
              fields: [
                {
                  label: "รหัสพนักงาน",
                  value: viewing.employee_code,
                  icon: HashIcon,
                },
                {
                  label: "แผนก",
                  value: viewing.department,
                  icon: BriefcaseIcon,
                },
                {
                  label: "สถานที่ทำงาน",
                  value: viewing.location,
                  icon: MapPinIcon,
                },
                // เบอร์โทรแสดงเฉพาะแผนก IT (API ไม่ส่งให้แผนกอื่น)
                ...(canManage
                  ? [
                      {
                        label: "เบอร์โทร",
                        icon: PhoneIcon,
                        value: viewing.phone && (
                          <a
                            href={`tel:${viewing.phone}`}
                            className="hover:text-primary hover:underline"
                          >
                            {viewing.phone}
                          </a>
                        ),
                      },
                    ]
                  : []),
                {
                  label: "อีเมล",
                  icon: MailIcon,
                  wide: true,
                  value: viewing.email && (
                    <a
                      href={`mailto:${viewing.email}`}
                      className="hover:text-primary hover:underline"
                    >
                      {viewing.email}
                    </a>
                  ),
                },
              ],
            },
            {
              title: `อุปกรณ์ที่ถืออยู่ (${Array.isArray(heldDevices) ? heldDevices.length : viewing.device_count})`,
              content:
                heldDevices === null ? (
                  <DetailEmpty>กำลังโหลด...</DetailEmpty>
                ) : heldDevices === "error" ? (
                  <DetailEmpty>โหลดรายการอุปกรณ์ไม่สำเร็จ</DetailEmpty>
                ) : heldDevices.length === 0 ? (
                  <DetailEmpty>ไม่มีอุปกรณ์ที่ถืออยู่</DetailEmpty>
                ) : (
                  <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                    {heldDevices.map((d) => (
                      <li
                        key={d.assignment_id}
                        className="flex items-center gap-3 bg-muted/40 px-4 py-3"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card text-muted-foreground ring-1 ring-border">
                          <LaptopIcon size={16} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {d.device_name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {[
                              d.device_type,
                              [d.brand, d.model].filter(Boolean).join(" "),
                              d.serial_number,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <span className="shrink-0 text-right text-xs text-muted-foreground">
                          เบิกเมื่อ {d.assigned_at}
                          <BorrowBadge
                            dueDate={d.due_date}
                            className="mt-0.5 block"
                          />
                        </span>
                      </li>
                    ))}
                  </ul>
                ),
            },
          ]}
          onClose={() => setViewing(null)}
        />
      )}

      {formOpen && (
        <ModalShell
          title={editing ? "แก้ไขข้อมูลพนักงาน" : "เพิ่มรายชื่อพนักงาน"}
          onClose={closeForm}
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleSave} className="space-y-5 text-xs">
            {/* ตัวอย่างการแสดงผล อัปเดตตามที่พิมพ์ */}
            <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-500/10 text-base font-semibold text-indigo-600 ring-1 ring-indigo-500/20 dark:text-indigo-300">
                {form.first_name.trim().slice(0, 1) || <UserIcon size={18} />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">
                  {fullName || (
                    <span className="font-normal text-muted-foreground">
                      ชื่อ - นามสกุล
                    </span>
                  )}
                </p>
                <p className="truncate text-muted-foreground">
                  {[form.employee_code.trim() || "รหัสพนักงาน", form.department]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {editing ? (
                <StatusSwitch
                  value={form.status}
                  onChange={(status) => setForm((f) => ({ ...f, status }))}
                />
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-700 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {EMPLOYEE_STATUS_LABEL.ACTIVE}
                </span>
              )}
            </div>
            {/* เปลี่ยนเป็นลาออก: API ยกเลิกงานค้างให้อัตโนมัติ (lib/employee-leave.ts ของ API) */}
            {editing?.status === "ACTIVE" && form.status === "INACTIVE" && (
              <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                เมื่อบันทึก ใบขอที่ยังไม่เสร็จ ใบโอนย้ายที่พนักงานคนนี้เป็นผู้รับ
                และคำขอขยายเวลายืม จะถูกยกเลิกอัตโนมัติ
                อุปกรณ์ที่ยังถืออยู่ให้บันทึกคืนที่หน้าหลัก
              </p>
            )}

            <FormSection icon={UserIcon} title="ข้อมูลพนักงาน">
              <Field label="รหัสพนักงาน" required>
                <IconInput icon={HashIcon}>
                  <TextInput
                    size="sm"
                    required
                    autoFocus={!editing}
                    autoComplete="off"
                    maxLength={20}
                    placeholder="เช่น E012"
                    className="pl-9 uppercase placeholder:normal-case"
                    value={form.employee_code}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        employee_code: e.target.value.toUpperCase(),
                      }))
                    }
                  />
                </IconInput>
              </Field>
              <div className="hidden sm:block" />
              <Field label="ชื่อจริง" required>
                <TextInput
                  size="sm"
                  required
                  maxLength={100}
                  autoComplete="off"
                  placeholder="เช่น กานต์สินี"
                  {...field("first_name")}
                />
              </Field>
              <Field label="นามสกุล" required>
                <TextInput
                  size="sm"
                  required
                  maxLength={100}
                  autoComplete="off"
                  placeholder="เช่น ใจงาม"
                  {...field("last_name")}
                />
              </Field>
            </FormSection>

            <FormSection icon={BriefcaseIcon} title="สังกัด">
              <Field label="แผนก">
                <SelectInput
                  size="sm"
                  {...field("department")}
                  placeholder="- เลือกแผนก -"
                  options={withCurrent(departments, form.department)}
                />
              </Field>
              <Field label="สถานที่ทำงาน">
                <SelectInput
                  size="sm"
                  {...field("location")}
                  placeholder="- เลือกสถานที่ -"
                  options={withCurrent(locations, form.location)}
                />
              </Field>
            </FormSection>

            <FormSection icon={PhoneIcon} title="ช่องทางติดต่อ">
              <Field label="เบอร์โทร">
                <IconInput icon={PhoneIcon}>
                  <TextInput
                    size="sm"
                    type="tel"
                    inputMode="tel"
                    maxLength={20}
                    autoComplete="off"
                    placeholder="081-234-5678"
                    className="pl-9"
                    {...field("phone")}
                  />
                </IconInput>
              </Field>
              <Field label="อีเมล">
                <IconInput icon={MailIcon}>
                  <TextInput
                    size="sm"
                    type="email"
                    maxLength={255}
                    autoComplete="off"
                    placeholder="name@company.co.th"
                    className="pl-9"
                    {...field("email")}
                  />
                </IconInput>
              </Field>
            </FormSection>

            {/* บัญชี LINE: เฉพาะตอนแก้ไขคนที่ผูกแล้ว (ยกเลิกการผูกเมื่อพนักงานเปลี่ยนบัญชี LINE) */}
            {editing?.line_linked && (
              <FormSection icon={Link2Icon} title="บัญชี LINE (ใช้ log in)">
                <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
                  <span className="text-muted-foreground">
                    ใช้เมื่อพนักงานเปลี่ยนบัญชี LINE
                  </span>
                  <button
                    type="button"
                    onClick={() => openUnlink(editing)}
                    className="h-8 rounded-lg border border-rose-500/40 px-3 font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                  >
                    ยกเลิกการผูก LINE
                  </button>
                </div>
              </FormSection>
            )}

            <FormError>{formError}</FormError>

            <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
              <p className="text-[11px] text-muted-foreground">
                <span className="text-rose-500">*</span> จำเป็นต้องกรอก
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={closeForm}
                  className="h-9 rounded-lg border border-border px-3.5 font-medium text-foreground hover:bg-muted"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving || !canSave}
                  className="h-9 rounded-lg bg-primary px-4 font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving
                    ? "กำลังบันทึก..."
                    : editing
                      ? "บันทึกการแก้ไข"
                      : "เพิ่มพนักงาน"}
                </button>
              </div>
            </div>
          </form>
        </ModalShell>
      )}

      {unlinking && (
        <ConfirmDialog
          tone="warning"
          icon={Link2Icon}
          title="ยกเลิกการผูกบัญชี LINE?"
          description="พนักงานจะถูกออกจากระบบทุกเครื่อง และต้องผูกบัญชี LINE ใหม่ (รหัสพนักงาน + เบอร์โทร) ตอนเข้าสู่ระบบครั้งถัดไป"
          subject={
            <DialogSubject
              badge={unlinking.first_name.slice(0, 1)}
              title={`${unlinking.first_name} ${unlinking.last_name}`}
              subtitle={[unlinking.employee_code, unlinking.department]
                .filter(Boolean)
                .join(" · ")}
            />
          }
          error={unlinkError}
          busy={unlinkBusy}
          confirmLabel="ยกเลิกการผูก"
          onConfirm={handleUnlink}
          onClose={() => !unlinkBusy && setUnlinking(null)}
        />
      )}

      {deleting && (
        <ConfirmDialog
          tone={isHardDelete ? "danger" : "warning"}
          icon={isHardDelete ? undefined : UserMinusIcon}
          title={
            isHardDelete ? "ลบพนักงานออกจากระบบถาวร?" : "เปลี่ยนสถานะเป็นออกแล้ว?"
          }
          description={
            isHardDelete
              ? "ลบแล้วกู้คืนไม่ได้ ลบได้เฉพาะพนักงานที่ไม่เคยมีประวัติการเบิกอุปกรณ์"
              : "พนักงานจะไม่สามารถเบิกอุปกรณ์ใหม่ได้ จนกว่าจะเปลี่ยนสถานะกลับ"
          }
          subject={
            <>
              <DialogSubject
                badge={deleting.first_name.slice(0, 1)}
                title={`${deleting.first_name} ${deleting.last_name}`}
                subtitle={[
                  deleting.employee_code,
                  deleting.department,
                  deleting.location,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
              {!isHardDelete && (
                <StatusTransition
                  from={{
                    label: EMPLOYEE_STATUS_LABEL.ACTIVE,
                    dot: EMPLOYEE_STATUS_DOT.ACTIVE,
                  }}
                  to={{
                    label: EMPLOYEE_STATUS_LABEL.INACTIVE,
                    dot: EMPLOYEE_STATUS_DOT.INACTIVE,
                  }}
                />
              )}
            </>
          }
          note={
            !isHardDelete && deleting.device_count > 0
              ? `พนักงานคนนี้ยังถืออุปกรณ์อยู่ ${deleting.device_count} ชิ้น ระบบจะไม่คืนให้อัตโนมัติ เปลี่ยนสถานะแล้วออกใบคืนแทนพนักงานได้ทันที ให้พนักงานเซ็นตอนนำเครื่องมาคืน`
              : undefined
          }
          error={deleteError}
          busy={deleteBusy}
          confirmLabel={isHardDelete ? "ลบถาวร" : "เปลี่ยนเป็นออกแล้ว"}
          onConfirm={handleDelete}
          onClose={closeDelete}
        />
      )}
      {leaver && (
        <ConfirmDialog
          tone="info"
          title="ออกใบคืนแทนพนักงานคนนี้เลยไหม?"
          description={`${leaver.first_name} ${leaver.last_name} ยังถืออุปกรณ์อยู่ ${leaver.device_count} ชิ้น และ log in ส่งใบคืนเองไม่ได้แล้ว ออกใบคืนแทนให้พนักงานเซ็นตอนนำเครื่องมาคืน เพื่อเก็บหลักฐานการคืน`}
          confirmLabel="ไปออกใบคืน"
          cancelLabel="ไว้ทีหลัง"
          onConfirm={() => router.push(`/handle-request?return_for=${leaver.id}`)}
          onClose={() => setLeaver(null)}
        />
      )}
    </>
  );
}

/** หัวข้อกลุ่มในฟอร์ม + ช่องกรอก 2 คอลัมน์ */
function FormSection({
  icon: Icon,
  title,
  children,
}: {
  icon: ComponentType<IconProps>;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h4 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <Icon size={13} />
        {title}
        <span className="h-px flex-1 bg-border" />
      </h4>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </section>
  );
}

/** ไอคอนด้านซ้ายในช่องกรอก (ช่องข้างในต้องมี pl-9) */
function IconInput({
  icon: Icon,
  children,
}: {
  icon: ComponentType<IconProps>;
  children: ReactNode;
}) {
  return (
    <div className="relative">
      <Icon
        size={14}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
      />
      {children}
    </div>
  );
}

/** สลับสถานะพนักงาน (ใช้ตอนแก้ไข พนักงานใหม่เป็น "ทำงานอยู่" เสมอ) */
function StatusSwitch({
  value,
  onChange,
}: {
  value: Employee["status"];
  onChange: (v: Employee["status"]) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="สถานะ"
      className="flex shrink-0 rounded-lg bg-card p-0.5 ring-1 ring-border"
    >
      {(["ACTIVE", "INACTIVE"] as const).map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={value === s}
          onClick={() => onChange(s)}
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
            value === s
              ? "bg-muted text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${EMPLOYEE_STATUS_DOT[s].split(" ")[0]}`}
          />
          {EMPLOYEE_STATUS_LABEL[s]}
        </button>
      ))}
    </div>
  );
}
