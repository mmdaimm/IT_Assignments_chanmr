"use client";

import { useState } from "react";
import {
  type Employee,
  type EmployeeInput,
  type SettingOption,
  type HeldDevice,
  createEmployee,
  deleteEmployee,
  getEmployee,
  updateEmployee,
} from "@/lib/api";
import {
  TableCardShell,
  FilterToolbarCard,
  ModalShell,
  RowActions,
} from "../components/management-views";
import {
  ConfirmDialog,
  DialogSubject,
  StatusTransition,
} from "../components/confirm-dialog";
import {
  BriefcaseIcon,
  HashIcon,
  LaptopIcon,
  MailIcon,
  MapPinIcon,
  PencilIcon,
  PhoneIcon,
  UserMinusIcon,
} from "../components/icons";
import { DetailDialog, DetailEmpty } from "../components/detail-dialog";
import {
  Field,
  FormError,
  SelectInput,
  TextInput,
} from "../components/form-fields";
import { useLoader, useTableList } from "../components/hooks";
import {
  EMPLOYEE_STATUS_DOT,
  EMPLOYEE_STATUS_LABEL,
  optionValues,
  withCurrent,
} from "@/lib/constants";
import { errorMessage, nullIfBlank } from "@/lib/utils";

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
}: {
  employees: Employee[];
  settings: SettingOption[];
}) {
  const departments = optionValues(settings, "DEPARTMENT");
  const locations = optionValues(settings, "LOCATION");

  // เริ่มจากข้อมูลที่โหลดมาจาก server แล้วแก้ใน state นี้หลังบันทึกทุกครั้ง
  const [list, setList] = useState(employees);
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
    filter2: (e, status) => e.status === status,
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

  const openForm = (emp: Employee | null) => {
    setEditing(emp);
    setForm(emp ? toForm(emp) : EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  };
  const closeForm = () => setFormOpen(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = toPayload(form);
    if (!payload.employee_code || !payload.first_name || !payload.last_name) return;

    setSaving(true);
    try {
      if (editing) {
        const saved = await updateEmployee(editing.id, payload);
        // API ไม่ส่ง device_count กลับมา จึงคงค่าเดิมไว้
        setList((prev) =>
          prev.map((emp) => (emp.id === editing.id ? { ...emp, ...saved } : emp)),
        );
      } else {
        const saved = await createEmployee(payload);
        setList((prev) => [{ device_count: 0, ...saved }, ...prev]);
        table.resetPage();
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(errorMessage(err, "บันทึกข้อมูลไม่สำเร็จ"));
    } finally {
      setSaving(false);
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
      }
      setDeleting(null);
    } catch (err) {
      setDeleteError(errorMessage(err, "ดำเนินการไม่สำเร็จ"));
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <>
      <FilterToolbarCard
        {...table.toolbar}
        queryPlaceholder="ค้นหา รหัสพนักงาน, ชื่อ-นามสกุล หรือ ตำแหน่ง"
        filter1DefaultLabel="- แผนก -"
        filter1Options={departments.map((d) => ({ value: d, label: d }))}
        filter2DefaultLabel="- สถานะพนักงาน -"
        filter2Options={[
          { value: "ACTIVE", label: "ปฏิบัติงาน" },
          { value: "INACTIVE", label: "ลาออก" },
        ]}
        onOpenAdd={() => openForm(null)}
      />

      <TableCardShell {...table.table}>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-foreground">
              <th className="w-16 px-4 py-3 text-center">No.</th>
              <th className="px-4 py-3">รหัส / ชื่อพนักงาน</th>
              <th className="px-4 py-3">แผนก / สถานที่</th>
              <th className="px-4 py-3">ติดต่อ</th>
              <th className="w-28 px-4 py-3 text-center">สถานะ</th>
              <th className="w-32 px-4 py-3 text-center">อุปกรณ์ที่ถือ</th>
              <th className="w-32 px-4 py-3 text-center">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70 text-[13px]">
            {table.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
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
                  <td className="px-4 py-3 font-medium text-foreground">
                    {e.employee_code} / {e.first_name} {e.last_name}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    <span>{e.department ?? "-"}</span>
                    <span className="text-muted-foreground/80">
                      {" "}
                      · {e.location ?? "-"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {[e.phone, e.email].filter(Boolean).join(" · ") || "-"}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      title={EMPLOYEE_STATUS_LABEL[e.status]}
                      className={`inline-block h-3.5 w-3.5 rounded-full ring-4 ${EMPLOYEE_STATUS_DOT[e.status]}`}
                    />
                  </td>
                  <td className="px-4 py-3 text-center">{e.device_count} ชิ้น</td>
                  <td className="px-4 py-3">
                    <RowActions
                      label={e.employee_code}
                      onView={() => openView(e)}
                      onEdit={() => openForm(e)}
                      onDelete={() => openDelete(e)}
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
                { label: "รหัสพนักงาน", value: viewing.employee_code, icon: HashIcon },
                { label: "แผนก", value: viewing.department, icon: BriefcaseIcon },
                { label: "สถานที่ทำงาน", value: viewing.location, icon: MapPinIcon },
                {
                  label: "เบอร์โทร",
                  icon: PhoneIcon,
                  value: viewing.phone && (
                    <a href={`tel:${viewing.phone}`} className="hover:text-primary hover:underline">
                      {viewing.phone}
                    </a>
                  ),
                },
                {
                  label: "อีเมล",
                  icon: MailIcon,
                  wide: true,
                  value: viewing.email && (
                    <a href={`mailto:${viewing.email}`} className="hover:text-primary hover:underline">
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
                            {[d.device_type, [d.brand, d.model].filter(Boolean).join(" "), d.serial_number]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          เบิกเมื่อ {d.assigned_at}
                        </span>
                      </li>
                    ))}
                  </ul>
                ),
            },
          ]}
          footer={
            <button
              type="button"
              onClick={() => {
                const emp = viewing;
                setViewing(null);
                openForm(emp);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-amber-500 px-5 text-[13px] font-medium text-white transition-colors hover:bg-amber-600"
            >
              <PencilIcon size={14} />
              แก้ไขข้อมูล
            </button>
          }
          onClose={() => setViewing(null)}
        />
      )}

      {formOpen && (
        <ModalShell
          title={editing ? "แก้ไขข้อมูลพนักงาน" : "เพิ่มรายชื่อพนักงาน"}
          onClose={closeForm}
        >
          <form onSubmit={handleSave} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <Field label="รหัสพนักงาน" required>
                <TextInput size="sm" required placeholder="เช่น E012" {...field("employee_code")} />
              </Field>
              <Field label="สถานะ">
                <SelectInput
                  size="sm"
                  {...field("status")}
                  options={[
                    { value: "ACTIVE", label: EMPLOYEE_STATUS_LABEL.ACTIVE },
                    { value: "INACTIVE", label: EMPLOYEE_STATUS_LABEL.INACTIVE },
                  ]}
                />
              </Field>
              <Field label="ชื่อจริง" required>
                <TextInput size="sm" required placeholder="เช่น กานต์สินี" {...field("first_name")} />
              </Field>
              <Field label="นามสกุล" required>
                <TextInput size="sm" required placeholder="เช่น ใจงาม" {...field("last_name")} />
              </Field>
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
              <Field label="เบอร์โทร">
                <TextInput size="sm" placeholder="081-234-5678" {...field("phone")} />
              </Field>
              <Field label="อีเมล">
                <TextInput
                  size="sm"
                  type="email"
                  placeholder="name@company.co.th"
                  {...field("email")}
                />
              </Field>
            </div>

            <FormError>{formError}</FormError>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeForm}
                className="h-9 rounded-lg border border-border px-3.5 font-medium text-foreground hover:bg-muted"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 rounded-lg bg-primary px-4 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {deleting && (
        <ConfirmDialog
          tone={isHardDelete ? "danger" : "warning"}
          icon={isHardDelete ? undefined : UserMinusIcon}
          title={
            isHardDelete
              ? "ลบพนักงานออกจากระบบถาวร?"
              : "เปลี่ยนสถานะเป็นออกแล้ว?"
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
              ? `พนักงานคนนี้ยังถืออุปกรณ์อยู่ ${deleting.device_count} ชิ้น ระบบจะไม่คืนให้อัตโนมัติ ต้องบันทึกคืนเองเมื่อได้ของคืน`
              : undefined
          }
          error={deleteError}
          busy={deleteBusy}
          confirmLabel={isHardDelete ? "ลบถาวร" : "เปลี่ยนเป็นออกแล้ว"}
          onConfirm={handleDelete}
          onClose={closeDelete}
        />
      )}
    </>
  );
}
