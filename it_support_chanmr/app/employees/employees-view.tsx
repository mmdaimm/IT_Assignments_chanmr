"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  type Employee,
  type SettingOption,
  type HeldDevice,
  createEmployee,
  deleteEmployee,
  getEmployee,
  getEmployees,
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
  EMPLOYEE_STATUS_DOT,
  EMPLOYEE_STATUS_LABEL,
  optionValues,
  withCurrent,
} from "@/lib/constants";

type SelectOption = { value: string; label: string };

export function EmployeesView({
  employees,
  settings,
}: {
  employees?: Employee[];
  settings: SettingOption[];
}) {
  const departments = optionValues(settings, "DEPARTMENT");
  const locations = optionValues(settings, "LOCATION");
  const [fetchedEmployees, setFetchedEmployees] = useState<Employee[]>([]);

  useEffect(() => {
    if (employees && employees.length > 0) return;
    getEmployees()
      .then(setFetchedEmployees)
      .catch((err) => console.error("Failed to fetch employees:", err));
  }, [employees]);

  // รวมข้อมูลระหว่าง prop ที่ส่งมากับข้อมูลที่ดึงเองโดยไม่ต้องใช้ setState
  const listEmployees =
    fetchedEmployees.length > 0 ? fetchedEmployees : (employees ?? []);
  const [pageSize, setPageSize] = useState(10);
  const [quickSearch, setQuickSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [toolbarQuery, setToolbarQuery] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [empCode, setEmpCode] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [department, setDepartment] = useState("");
  const [location, setLocation] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Employee["status"]>("ACTIVE");
  const [addOpen, setAddOpen] = useState(false);
  const [viewing, setViewing] = useState<Employee | null>(null);
  // อุปกรณ์ที่พนักงานที่กำลังดูถืออยู่: null = กำลังโหลด
  const [heldDevices, setHeldDevices] = useState<HeldDevice[] | "error" | null>(
    null,
  );
  // กันผลของคนก่อนหน้ามาทับ ถ้าผู้ใช้ปิดแล้วเปิดดูคนอื่นเร็ว ๆ
  const viewRequest = useRef(0);
  const openView = async (emp: Employee) => {
    const req = ++viewRequest.current;
    setViewing(emp);
    setHeldDevices(null);
    try {
      const detail = await getEmployee(emp.id);
      if (req === viewRequest.current) setHeldDevices(detail.devices);
    } catch {
      if (req === viewRequest.current) setHeldDevices("error");
    }
  };
  const [editing, setEditing] = useState<Employee | null>(null);
  const [applied, setApplied] = useState({
    query: "",
    dept: "all",
    status: "all",
  });
  const openAdd = () => {
    setEmpCode("");
    setFirstName("");
    setLastName("");
    setDepartment("");
    setLocation("");
    setPhone("");
    setEmail("");
    setStatus("ACTIVE");
    setFormError(null);
    setAddOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setFormError(null);
    setAddOpen(false);
    setEditing(emp);
    setEmpCode(emp.employee_code);
    setFirstName(emp.first_name);
    setLastName(emp.last_name);
    setDepartment(emp.department ?? "");
    setLocation(emp.location ?? "");
    setPhone(emp.phone ?? "");
    setEmail(emp.email ?? "");
    setStatus(emp.status);
  };
  const [deleting, setDeleting] = useState<Employee | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empCode.trim() || !firstName.trim() || !lastName.trim()) return;

    const payload = {
      employee_code: empCode.trim(),
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      department: department || null,
      location: location.trim() || null,
      phone: phone.trim() || null,
      email: email.trim() || null,
      status,
    };

    let returned;
    try {
      returned = editing
        ? await updateEmployee(editing.id, payload)
        : await createEmployee(payload);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "บันทึกข้อมูลไม่สำเร็จ");
      return;
    }

    if (editing) {
      const updated: Employee = { ...editing, ...returned };
      setFetchedEmployees((prev) =>
        (prev.length > 0 ? prev : listEmployees).map((emp) =>
          emp.id === editing.id ? updated : emp,
        ),
      );
      setEditing(null);
    } else {
      const created: Employee = { device_count: 0, ...returned };
      setFetchedEmployees((prev) => [
        created,
        ...(prev.length > 0 ? prev : listEmployees),
      ]);
      setAddOpen(false);
    }
  };

  // พนักงานที่ทำงานอยู่: กดลบ = เปลี่ยนสถานะเป็นออกแล้ว (ไม่คืนอุปกรณ์อัตโนมัติ)
  // พนักงานที่ออกแล้ว: กดลบ = ลบออกจาก DB (API ไม่ให้ลบถ้ามีประวัติการเบิก)
  const isHardDelete = deleting?.status === "INACTIVE";
  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      if (isHardDelete) {
        await deleteEmployee(deleting.id);
      } else {
        await updateEmployee(deleting.id, { status: "INACTIVE" });
      }
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "ดำเนินการไม่สำเร็จ");
      setDeleteBusy(false);
      return;
    }
    const base = fetchedEmployees.length > 0 ? fetchedEmployees : listEmployees;
    setFetchedEmployees(
      isHardDelete
        ? base.filter((ef) => ef.id !== deleting.id)
        : base.map((ef) =>
            ef.id === deleting.id ? { ...ef, status: "INACTIVE" } : ef,
          ),
    );
    setDeleteBusy(false);
    setDeleting(null);
  };

  const openDelete = (emp: Employee) => {
    setDeleteError(null);
    setDeleting(emp);
  };
  const closeDelete = () => {
    if (!deleteBusy) setDeleting(null);
  };

  const filtered = useMemo(() => {
    const qQuick = quickSearch.trim().toLowerCase();
    const qToolbar = applied.query.trim().toLowerCase();
    const dept = applied.dept.trim();
    const st = applied.status.trim().toUpperCase();

    return listEmployees.filter((e) => {
      // 1. กรองตามแผนกจาก Toolbar
      if (dept && dept !== "all" && (e.department ?? "").trim() !== dept) {
        return false;
      }

      // 2. กรองตามสถานะจาก Toolbar (ตรงกับ ENUM ใน Database)
      if (st && st !== "ALL" && e.status.toUpperCase() !== st) {
        return false;
      }

      // 3. กรองคำค้นหาจาก Toolbar (กดปุ่มค้นหา)
      if (qToolbar) {
        const matchToolbar = [
          e.employee_code,
          e.first_name,
          e.last_name,
          e.department,
          e.location,
          e.phone,
          e.email,
        ].some((v) => v?.toLowerCase().includes(qToolbar));
        if (!matchToolbar) return false;
      }

      // 4. กรองคำค้นหาด่วน (พิมพ์แล้วกรองทันที)
      if (qQuick) {
        const matchQuick = [
          e.employee_code,
          e.first_name,
          e.last_name,
          e.department,
          e.location,
          e.phone,
          e.email,
        ].some((v) => v?.toLowerCase().includes(qQuick));
        if (!matchQuick) return false;
      }
      return true;
    });
  }, [listEmployees, quickSearch, applied]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  return (
    <>
      <FilterToolbarCard
        query={toolbarQuery}
        onQueryChange={setToolbarQuery}
        queryPlaceholder="ค้นหา รหัสพนักงาน, ชื่อ-นามสกุล หรือ ตำแหน่ง"
        filter1={deptFilter}
        onFilter1Change={setDeptFilter}
        filter1DefaultLabel="- แผนก -"
        filter1Options={departments.map((d) => ({
          value: d,
          label: d,
        }))}
        filter2={statusFilter}
        onFilter2Change={setStatusFilter}
        filter2DefaultLabel="- สถานะพนักงาน -"
        filter2Options={[
          { value: "ACTIVE", label: "ปฏิบัติงาน" },
          { value: "INACTIVE", label: "ลาออก" },
        ]}
        onSearchSubmit={(e) => {
          e.preventDefault();
          setApplied({
            query: toolbarQuery,
            dept: deptFilter,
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
              <th className="px-4 py-3">รหัส / ชื่อพนักงาน</th>
              <th className="px-4 py-3">แผนก / สถานที่</th>
              <th className="px-4 py-3">ติดต่อ</th>
              <th className="w-28 px-4 py-3 text-center">สถานะ</th>
              <th className="w-32 px-4 py-3 text-center">อุปกรณ์ที่ถือ</th>
              <th className="w-32 px-4 py-3 text-center">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70 text-[13px]">
            {paginated.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-xs text-muted-foreground"
                >
                  ไม่พบข้อมูลพนักงานที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              paginated.map((e, idx) => (
                <tr key={e.id} className="transition-colors hover:bg-muted/35">
                  <td className="px-4 py-3 text-center text-muted-foreground">
                    {(safePage - 1) * pageSize + idx + 1}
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
                      onEdit={() => openEdit(e)}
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
              title: `อุปกรณ์ที่ถืออยู่ (${heldDevices === "error" || heldDevices === null ? viewing.device_count : heldDevices.length})`,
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
                openEdit(emp);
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

      {(addOpen || editing) && (
        <ModalShell
          title={editing ? "แก้ไขข้อมูลพนักงาน" : "เพิ่มรายชื่อพนักงาน"}
          onClose={() => {
            setAddOpen(false);
            setEditing(null);
          }}
        >
          <form onSubmit={handleSave} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  รหัสพนักงาน
                </label>
                <input
                  type="text"
                  required
                  value={empCode}
                  onChange={(e) => setEmpCode(e.target.value)}
                  placeholder="เช่น E012"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  สถานะ
                </label>
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as Employee["status"])
                  }
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-foreground outline-none focus:border-primary"
                >
                  <option value="ACTIVE">ทำงานอยู่</option>
                  <option value="INACTIVE">ออกแล้ว</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  ชื่อจริง
                </label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="เช่น กานต์สินี"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  นามสกุล
                </label>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="เช่น ใจงาม"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  แผนก
                </label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-foreground outline-none focus:border-primary"
                >
                  <option value="">- เลือกแผนก -</option>
                  {withCurrent(departments, department).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  สถานที่ทำงาน
                </label>
                <select
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-foreground outline-none focus:border-primary"
                >
                  <option value="">- เลือกสถานที่ -</option>
                  {withCurrent(locations, location).map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  เบอร์โทร
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="081-234-5678"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  อีเมล
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.co.th"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground outline-none focus:border-primary"
                />
              </div>
            </div>

            {formError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
              >
                {formError}
              </p>
            )}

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
