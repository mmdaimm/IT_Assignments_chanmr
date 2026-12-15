'use client';

import {
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent
} from 'react';
import { 
    type DeviceAssignmentRow,
    getDeviceDisplayName,
    Device,
    Employee,
    getAssignments,
} from '@/lib/api';
import {
  TableCardShell,
  FilterToolbarCard,
  ModalShell,
  RowActions
} from '../components/management-views';
import { 
  DEVICE_ASSIGNMENT_ROW_EMPTY_FORM,
  DEVICE_TYPES,
  DeviceAssignmentRowForm,
} from '@/lib/constants';

const toForm = (d: DeviceAssignmentRow): DeviceAssignmentRowForm => ({
  device_id: d.device_id,
  employee_id: d.employee_id,
  assigned_at: d.assigned_at,
  returned_at: d.returned_at ?? '',
  note: d.note ?? '',

  device_type: d.device_type,
  brand: d.brand ?? '',
  model: d.model ?? '',
  serial_number: d.serial_number ?? '',
  teamview_id: d.teamview_id ?? '',

  employee_code: d.employee_code,
  first_name: d.first_name,
  last_name: d.last_name,
  department: d.department ?? '',
});

export function MatchedView ({ deviceAssign = [], devices = [], employees = [], hideEdit = false}: {
    deviceAssign?: DeviceAssignmentRow[]; devices?: Device[]; employees?: Employee[]; hideEdit?: boolean;}) {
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
  const [form, setForm] = useState<DeviceAssignmentRowForm>(DEVICE_ASSIGNMENT_ROW_EMPTY_FORM);
  const [returning, setReturning] = useState<DeviceAssignmentRow | null>(null);
  const [returnDate, setReturnDate] = useState("");
  const field = (name: keyof DeviceAssignmentRowForm) => ({
    value: form[name] === '' ? '' : String(form[name]),
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      {
        const val = e.target.value;
        // ถ้าเป็นช่อง ID ให้เก็บเป็นตัวเลข (หรือ '' ถ้าเลือกค่าว่าง)
        const parsed =
        (name === 'device_id' || name === 'employee_id') && val !== ''
          ? Number(val)
          : val;
          setForm((f) => ({ ...f, [name]: parsed })
        );
      },
    });

  const [fetchedAssignments, setFetchedAssignments] = useState<DeviceAssignmentRow[]>([]);
  const listAssignments = fetchedAssignments.length > 0 ? fetchedAssignments : (deviceAssign ?? []);
  const filtered = useMemo(() => {
    const qs = [applied.query, quickSearch]
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const typeFilter = applied.type.trim().toUpperCase();
    const statusFilter = applied.status.trim().toUpperCase();

    return listAssignments.filter((d) => {
      if (typeFilter && typeFilter !== 'ALL' && d.device_type.toUpperCase() !== typeFilter) return false;
      const rowStatus = d.returned_at === null ? 'ACTIVE' : 'RETURNED';
      if (statusFilter && statusFilter !== 'ALL' && rowStatus !== statusFilter) return false;

      const text = [
        getDeviceDisplayName(d),
        d.serial_number,
        d.teamview_id,
        d.teamview_id?.replace(/\s+/g, ''),
        d.brand,
        d.model,
        d.device_type,
        d.employee_code,
        d.first_name,
        d.last_name,
        d.note,
      ].filter(Boolean).join(' ').toLowerCase();
      return qs.every((q) => text.includes(q));
    });
  }, [listAssignments, applied, quickSearch]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginated = useMemo(
      () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
      [filtered, safePage, pageSize]
    );
    const [viewing, setViewing] = useState<DeviceAssignmentRow | null>(null);
    const handleReturn = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!returning || !returnDate) return;

      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/assignments/${returning.id}`, {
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
      const latestAssignments = await getAssignments();
      setFetchedAssignments(latestAssignments);
      setReturning(null);
      setReturning(null);
    }
    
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
                            onDelete={() => {
                              setReturnDate(new Date().toLocaleDateString('en-CA'));
                              setReturning(item);
                            }}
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
          {returning && (
        <ModalShell
          title="ยืนยันการคืนอุปกรณ์"
          onClose={() => setReturning(null)}
        >
          <form onSubmit={handleReturn} className="space-y-4 text-xs">
            <p className="text-foreground">
              บันทึกคืน{' '}
              <span className="font-semibold">
                {getDeviceDisplayName(returning)}
              </span>{' '}
              จาก{' '}
              <span className="font-semibold">
                {returning.employee_code} · {returning.first_name}{' '}
                {returning.last_name}
              </span>
            </p>

            <div>
              <label className="mb-1 block font-medium text-foreground">
                วันที่คืน
              </label>
              <input
                type="date"
                required
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground outline-none focus:border-primary"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturning(null)}
                className="h-9 rounded-lg border border-border px-3.5 font-medium text-foreground hover:bg-muted"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="h-9 rounded-lg bg-rose-600 px-4 font-medium text-white hover:bg-rose-700"
              >
                ยืนยันการคืน
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </>
  );
}