"use client";

import { useEffect, useMemo, useState } from "react";
import { type Employee, getEmployees } from "@/lib/api";
import {
  TableCardShell,
  FilterToolbarCard,
  ModalShell,
  RowActions,
} from "../components/management-views";
import { EMPLOYEE_DEPARTMENTS } from "../components/dashboard-data";
import { EMPLOYEE_STATUS_DOT, EMPLOYEE_STATUS_LABEL } from "@/lib/constants";

type SelectOption = { value: string; label: string };

export function EmployeesView({ employees }: { employees?: Employee[] }) {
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
  const [department, setDepartment] = useState(EMPLOYEE_DEPARTMENTS[0]);
  const [location, setLocation] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Employee["status"]>("ACTIVE");
  const [addOpen, setAddOpen] = useState(false);
  const [viewing, setViewing] = useState<Employee | null>(null);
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
    setDepartment(EMPLOYEE_DEPARTMENTS[0]);
    setLocation("");
    setPhone("");
    setEmail("");
    setStatus("ACTIVE");
    setAddOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setAddOpen(false);
    setEditing(emp);
    setEmpCode(emp.employee_code);
    setFirstName(emp.first_name);
    setLastName(emp.last_name);
    setDepartment(emp.department ?? EMPLOYEE_DEPARTMENTS[0]);
    setLocation(emp.location ?? "");
    setPhone(emp.phone ?? "");
    setEmail(emp.email ?? "");
    setStatus(emp.status);
  };
  const [deleting, setDeleting] = useState<Employee | null>(null);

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

    const url = editing
      ? `${process.env.NEXT_PUBLIC_API_URL}/employees/${editing.id}`
      : `${process.env.NEXT_PUBLIC_API_URL}/employees`;

    const res = await fetch(url, {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      alert("บันทึกข้อมูลไม่สำเร็จ กรุณาตรวจสอบรหัสพนักงานซ้ำ");
      return;
    }
    const body = await res.json().catch(() => null);
    const returned = body?.data ?? body;

    if (editing) {
      const updated: Employee = {
        ...editing,
        ...payload,
        ...(returned && typeof returned === "object" ? returned : {}),
      };
      setFetchedEmployees((prev) =>
        (prev.length > 0 ? prev : listEmployees).map((emp) =>
          emp.id === editing.id ? updated : emp,
        ),
      );
      setEditing(null);
    } else {
      const created: Employee = {
        id: returned?.id ?? Date.now(),
        device_count: 0,
        ...payload,
        ...(returned && typeof returned === "object" ? returned : {}),
      };
      setFetchedEmployees((prev) => [
        created,
        ...(prev.length > 0 ? prev : listEmployees),
      ]);
      setAddOpen(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL}/employees/${deleting.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "INACTIVE" }),
      },
    );
    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      alert(errBody?.message ?? "อัปเดตสถานะไม่สำเร็จ");
      return;
    }
    setFetchedEmployees((prev) =>
      (prev.length > 0 ? prev : listEmployees).map((ef) =>
        ef.id === deleting.id ? { ...ef, status: "INACTIVE" } : ef,
      ),
    );
    setDeleting(null);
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
        filter1Options={EMPLOYEE_DEPARTMENTS.map((d) => ({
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
                      onView={() => setViewing(e)}
                      onEdit={() => openEdit(e)}
                      onDelete={() => setDeleting(e)}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </TableCardShell>

      {viewing && (
        <ModalShell title="ข้อมูลพนักงาน" onClose={() => setViewing(null)}>
          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">รหัสพนักงาน:</dt>
              <dd className="font-semibold text-foreground">
                {viewing.employee_code}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">ชื่อ-นามสกุล:</dt>
              <dd className="font-semibold text-foreground">
                {viewing.first_name} {viewing.last_name}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">แผนก:</dt>
              <dd className="text-foreground">{viewing.department ?? "-"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">สถานที่ทำงาน:</dt>
              <dd className="text-foreground">{viewing.location ?? "-"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">เบอร์โทร:</dt>
              <dd className="text-foreground">{viewing.phone ?? "-"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">อีเมล:</dt>
              <dd className="text-foreground">{viewing.email ?? "-"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">สถานะ:</dt>
              <dd className="inline-flex items-center gap-2 font-medium text-foreground">
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full ring-4 ${
                    EMPLOYEE_STATUS_DOT[viewing.status]
                  }`}
                />
                {EMPLOYEE_STATUS_LABEL[viewing.status]}
              </dd>
            </div>
          </dl>
        </ModalShell>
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
                  {EMPLOYEE_DEPARTMENTS.map((d) => (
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
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="เช่น สำนักงานใหญ่ ชั้น 3"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground outline-none focus:border-primary"
                />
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
        <ModalShell title="ยืนยันการลบข้อมูล" onClose={() => setDeleting(null)}>
          <div className="space-y-4 text-xs">
            <p className="text-foreground">
              ต้องการลบพนักงาน{" "}
              <span className="font-semibold">
                {deleting.employee_code} · {deleting.first_name}{" "}
                {deleting.last_name}
              </span>{" "}
              ใช่หรือไม่?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="h-9 rounded-lg border border-border px-3.5 font-medium text-foreground hover:bg-muted"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="h-9 rounded-lg bg-rose-600 px-4 font-medium text-white hover:bg-rose-700"
              >
                ลบข้อมูล
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </>
  );
}
