'use client';

import { useEffect, useMemo, useState } from 'react';
import { 
    DeviceType,
    type DeviceAssignmentRow,
    DeviceStatus,
    getDeviceDisplayName,
    getAssignments,
    Device,
    Employee,
    getDevices,
    getEmployees
} from '@/lib/api';
import {
  TableCardShell,
  FilterToolbarCard,
  ModalShell,
  RowActions
} from '../components/management-views';

const DEVICE_TYPES: DeviceType[] = [
  "LAPTOP",
  "DESKTOP",
  "MONITOR",
  "PRINTER",
  "NETWORK",
  "PHONE"
];

export function MatchedView ({ 
  deviceAssign, hideAdd = false,}: {
    deviceAssign?: DeviceAssignmentRow[]; hideAdd?: boolean;}) {
  const [fetchedAssignments, setFetchedAssignments] = useState<
    DeviceAssignmentRow[] | null
  >(null);

  const [deviceOptions, setDeviceOptions] = useState<Device[]>([]);
  const [employeeOptions, setEmployeeOptions] = useState<Employee[]>([]);
  
  //list device assignment
  useEffect(() => {
    if (deviceAssign && deviceAssign.length > 0) return;
    getAssignments()
      .then(setFetchedAssignments)
      .catch((err) => console.error('Failed to fetch assignments:', err));
  }, [deviceAssign]);

  //list devices and employees
  useEffect(() => {
    getDevices()
      .then(setDeviceOptions)
      .catch((err) => console.error('Failed to fetch devices:', err));
    getEmployees()
      .then(setEmployeeOptions)
      .catch((err) => console.error('Failed to fetch employees:', err));
  }, []);

  const listAssignments = fetchedAssignments ?? deviceAssign ?? [];

  const [toolbarQuery, setToolbarQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [applied, setApplied] = useState({
    query: "",
    type: "all",
    status: "all",
  });
  const [addOpen, setAddOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [serialNo, setSerialNo] = useState("");
  const [assetCode, setAssetCode] = useState("");
  const [employeeName, setEmployeeName] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [assignedAt, setAssignedAt] = useState("");
  const [returnedAt, setReturnedAt] = useState("");
  const [note, setNote] = useState("");
  const [department, setDepartment] = useState("");
  const [deviceType, setDeviceType] = useState<DeviceType>("LAPTOP");
  const [status, setStatus] = useState<DeviceStatus>("active");
  const [editing, setEditing] = useState<DeviceAssignmentRow | null>(null);
  const [returning, setReturning] = useState<DeviceAssignmentRow | null>(null);
  const [returnDate, setReturnDate] = useState("");

  const filtered = useMemo(() => {
  const q1 = applied.query.trim().toLowerCase();
  const q2 = quickSearch.trim().toLowerCase();
  const typeFilter = applied.type.trim().toUpperCase();
  const statusFilter = applied.status.trim().toUpperCase();

  return listAssignments.filter((item) => {
    if (
      typeFilter &&
      typeFilter !== 'ALL' &&
      item.device_type.toUpperCase() !== typeFilter
    ) {
      return false;
    }

    const rowStatus = item.returned_at === null ? 'ACTIVE' : 'RETURNED';
    if (statusFilter && statusFilter !== 'ALL' && rowStatus !== statusFilter) {
      return false;
    }

    const text = [
      getDeviceDisplayName(item),
      item.serial_number,
      item.teamview_id,
      item.brand,
      item.model,
      item.device_type,
      item.employee_code,
      item.first_name,
      item.last_name,
      item.note,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const compactTv = (item.teamview_id ?? '').replace(/\s+/g, '').toLowerCase();
    const match = (q: string) =>
      !q ||
      text.includes(q) ||
      (compactTv.length > 0 && compactTv.includes(q.replace(/\s+/g, '')));

      return match(q1) && match(q2);
    });
  }, [listAssignments, applied, quickSearch]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginated = useMemo(
      () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
      [filtered, safePage, pageSize]
    );

    const openAdd = () => {
        setEditing(null);
        setDeviceId('');
        setEmployeeId('');
        setAssignedAt(new Date().toISOString().slice(0, 10));
        setReturnedAt('');
        setNote('');
        setAddOpen(true);
      };
    
    const openEdit = (d: DeviceAssignmentRow) => {
      setDeviceId(String(d.device_id));
      setEmployeeId(String(d.employee_id));
      setAssignedAt(d.assigned_at.slice(0, 10));
      setReturnedAt(d.returned_at ? d.returned_at.slice(0, 10) : '');
      setNote(d.note ?? '');
      setEditing(d);
    };

    const [viewing, setViewing] = useState<DeviceAssignmentRow | null>(null);
    
    const handleSave = async (e: React.FormEvent) => {
      e.preventDefault();
      const parsedDeviceId = Number(deviceId);
      const parsedEmployeeId = Number(employeeId);
      if (!parsedDeviceId || !parsedEmployeeId || !assignedAt) return;

      const payload = {
        device_id: parsedDeviceId,
        employee_id: parsedEmployeeId,
        assigned_at: assignedAt,
        returned_at: returnedAt || null,
        note: note.trim() || null,
      };

      const url = editing
        ? `${process.env.NEXT_PUBLIC_API_URL}/assignments/${editing.id}`
        : `${process.env.NEXT_PUBLIC_API_URL}/assignments`;

      const res = await fetch(url, {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        alert(errBody?.message ?? 'บันทึกรายการเบิก-จ่ายไม่สำเร็จ');
        return;
      }

      const saved: DeviceAssignmentRow = await res.json();

      if (editing) {
        setFetchedAssignments((prev) =>
          (prev ?? deviceAssign ?? []).map((row) =>
            row.id === editing.id ? saved : row,
        ),
      );
      setEditing(null);
      } else {
        setFetchedAssignments((prev) => [saved, ...(prev ?? deviceAssign ?? [])]);
        setAddOpen(false);
        setCurrentPage(1);
      }
    };

    const handleReturn = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!returning || !returnDate) return;

      const apiBase =
        process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
      const res = await fetch(`${apiBase}/assignments/${returning.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returned_at: returnDate }),
      });
    
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        alert(errBody?.message ?? 'บันทึกการคืนอุปกรณ์ไม่สำเร็จ');
        return;
      }

      const saved: DeviceAssignmentRow = await res.json();
      setFetchedAssignments((prev) =>
        (prev ?? deviceAssign ?? []).map((row) =>
          row.id === returning.id ? saved : row,
        ),
      );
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
            filter1Options={DEVICE_TYPES.map((t) => ({ value: t, label: t }))}
            filter2={statusFilter}
            onFilter2Change={setStatusFilter}
            filter2DefaultLabel="- สถานะการใช้งาน -"
            filter2Options={[
                { value: 'ACTIVE', label: 'กำลังใช้งาน' },
                { value: 'RETURNED', label: 'คืนแล้ว' },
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
            onOpenAdd={hideAdd ? undefined : openAdd}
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
                      <td colSpan={5} className="px-4 py-10 text-center text-xs text-muted-foreground">
                          ไม่พบข้อมูลอุปกรณ์ที่ตรงกับเงื่อนไขการค้นหา
                      </td>
                  </tr>
              ) : (
                  paginated.map((item, idx) => {
                  const deviceName = getDeviceDisplayName(item);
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
                              title={isActive ? 'กำลังใช้งาน' : `คืนแล้ว (${item.returned_at})`}
                              className={`inline-block h-3.5 w-3.5 rounded-full ring-4 ${
                                  isActive
                                  ? 'bg-emerald-500 ring-emerald-500/20'
                                  : 'bg-slate-400 ring-slate-400/20'
                              }`}
                          />
                      </td>
                      <td className="px-4 py-3 text-center">
                          <RowActions
                            label={`${deviceName} - ${employeeFullName}`}
                            onView={() => setViewing(item)}
                            onEdit={() => openEdit(item)}
                            onDelete={() => setReturning(item)}
                          />
                      </td>
                    </tr>);
                  })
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
                    {viewing.serial_number}
                  </dd>
                </div>
                  <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">รหัสพนักงาน:</dt>
                      <dd className="font-semibold text-foreground">
                        {viewing.employee_code}
                      </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">ผู้ถือครอง:</dt>
                      <dd className="font-semibold text-foreground">
                        {viewing.first_name} {viewing.last_name}
                      </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">แผนก:</dt>
                      <dd className="text-foreground">{viewing.department}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">ประเภทอุปกรณ์:</dt>
                      <dd className="text-foreground">{viewing.device_type}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">สถานะ:</dt>
                    <dd className="inline-flex items-center gap-1.5 font-medium text-foreground">
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-full ${
                          viewing.returned_at === null ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      {
                        viewing.returned_at === null
                        ? 'กำลังใช้งาน'
                        : `คืนแล้ว (${viewing.returned_at.slice(0, 10)})`
                      }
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
                อุปกรณ์
              </label>
              <select
                required
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-foreground outline-none focus:border-primary"
              >
                <option value="">- เลือกอุปกรณ์ -</option>
                {deviceOptions.map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {getDeviceDisplayName(d)} · {d.device_type}
                  </option>
                ))}
              </select>

            </div>
            <div>
              <label className="mb-1 block font-medium text-foreground">
                  พนักงาน
              </label>
              <select
                required
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-foreground outline-none focus:border-primary"
              >
                <option value="">- เลือกพนักงาน -</option>
                {employeeOptions.map((emp) => (
                  <option key={emp.id} value={String(emp.id)}>
                    {emp.employee_code} · {emp.first_name} {emp.last_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  วันที่เบิก
                </label>
                <input
                  type="date"
                  required
                  value={assignedAt}
                  onChange={(e) => setAssignedAt(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  วันที่คืน (ว่าง = กำลังใช้งาน)
                </label>
                <input
                  type="date"
                  value={returnedAt}
                  onChange={(e) => setReturnedAt(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground outline-none focus:border-primary"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium text-foreground">
                หมายเหตุ
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น เบิกใช้งานประจำตำแหน่ง"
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