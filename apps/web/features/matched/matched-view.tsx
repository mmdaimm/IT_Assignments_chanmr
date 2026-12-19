"use client";

import { useState } from "react";
import {
  type DeviceAssignmentRow,
  type SettingOption,
  updateAssignment,
} from "@/lib/api";
import {
  TableCardShell,
  FilterToolbarCard,
  RowActions,
} from "@/components/ui/management-views";
import { ConfirmDialog, DialogSubject } from "@/components/ui/confirm-dialog";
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
} from "@/components/ui/icons";
import { DetailDialog } from "@/components/ui/detail-dialog";
import { inputClass } from "@/components/ui/form-fields";
import { useTableList } from "@/hooks";
import { downloadXlsx } from "@/lib/xlsx";
import { ASSIGNMENT_EXPORT_COLUMNS } from "@/lib/export-columns";
import {
  REQUEST_TYPE_LABEL,
  borrowDue,
  optionValues,
} from "@/lib/constants";
import { BorrowBadge } from "@/components/ui/borrow-badge";
import { errorMessage, today } from "@/lib/utils";

const rowStatus = (d: DeviceAssignmentRow) =>
  d.returned_at === null ? "ACTIVE" : "RETURNED";

/** ตัวกรองสถานะ: กำลังใช้งาน / คืนแล้ว / ยืมอยู่ / เกินกำหนดคืน */
const matchStatus = (d: DeviceAssignmentRow, status: string) => {
  if (status === "BORROWED") return !!borrowDue(d.due_date, d.returned_at);
  if (status === "OVERDUE") return !!borrowDue(d.due_date, d.returned_at)?.overdue;
  return rowStatus(d) === status;
};


export function MatchedView({
  deviceAssign,
  settings,
  canManage,
}: {
  deviceAssign: DeviceAssignmentRow[];
  settings: SettingOption[];
  /** แผนก IT เท่านั้น: แผนกอื่นไม่เห็นปุ่มคืนอุปกรณ์ (ดูรายละเอียดได้อย่างเดียว) */
  canManage: boolean;
}) {
  // เริ่มจากข้อมูลที่โหลดมาจาก server แล้วแก้ใน state นี้ทุกครั้งที่บันทึกคืน
  const [assignments, setAssignments] = useState(deviceAssign);
  const list = useTableList(assignments, {
    searchText: (d) => [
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
    ],
    filter1: (d, type) => d.device_type === type,
    filter2: matchStatus,
    // ใหม่/เก่า ตามวันที่เบิก ถ้าวันเดียวกันใช้ลำดับที่บันทึก
    sortBy: (d) => [d.assigned_at, d.id],
    // กำลังใช้งานขึ้นก่อนคืนแล้วเสมอ ไม่ว่าจะเรียงแบบไหน
    groupBy: (d) => (rowStatus(d) === "ACTIVE" ? 0 : 1),
  });

  const [viewing, setViewing] = useState<DeviceAssignmentRow | null>(null);
  const [returning, setReturning] = useState<DeviceAssignmentRow | null>(null);
  const [returnDate, setReturnDate] = useState("");
  const [returnBusy, setReturnBusy] = useState(false);
  const [returnError, setReturnError] = useState<string | null>(null);

  const openReturn = (item: DeviceAssignmentRow) => {
    setReturnDate(today());
    setReturnError(null);
    setReturning(item);
  };

  const handleReturn = async () => {
    if (!returning || !returnDate) return;
    setReturnBusy(true);
    setReturnError(null);

    let saved: DeviceAssignmentRow;
    try {
      saved = await updateAssignment(returning.id, { returned_at: returnDate });
    } catch (err) {
      setReturnError(errorMessage(err, "บันทึกการคืนอุปกรณ์ไม่สำเร็จ"));
      setReturnBusy(false);
      return;
    }

    // API คืนแถวที่อัปเดตครบทุกคอลัมน์แล้ว จึงแทนที่แถวเดิมได้เลย
    setAssignments((prev) => prev.map((row) => (row.id === saved.id ? saved : row)));
    setReturnBusy(false);
    setReturning(null);
  };


  return (
    <>
      <FilterToolbarCard
        {...list.toolbar}
        queryPlaceholder="ค้นหา เลขที่ หรือ ชื่อผู้ใช้งาน"
        filter1DefaultLabel="- ประเภท -"
        filter1Options={optionValues(settings, "DEVICE_TYPE").map((t) => ({
          value: t,
          label: t,
        }))}
        filter2DefaultLabel="- สถานะการใช้งาน -"
        filter2Options={[
          { value: "ACTIVE", label: "กำลังใช้งาน" },
          { value: "RETURNED", label: "คืนแล้ว" },
          { value: "BORROWED", label: "ยืมอยู่" },
          { value: "OVERDUE", label: "เกินกำหนดคืน" },
        ]}
        onExport={
          canManage
            ? () => downloadXlsx("ประวัติการเบิกอุปกรณ์", ASSIGNMENT_EXPORT_COLUMNS, list.allRows)
            : undefined
        }
      />
      <TableCardShell {...list.table}>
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
            {list.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-10 text-center text-xs text-muted-foreground"
                >
                  ไม่พบข้อมูลอุปกรณ์ที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              list.rows.map((item, idx) => {
                const deviceName = item.device_name;
                const employeeFullName = `${item.first_name} ${item.last_name}`;
                const isActive = item.returned_at === null;
                return (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-muted/35"
                  >
                    <td className="px-4 py-3 text-center text-muted-foreground">
                      {list.rowNumber(idx)}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {/* ชื่อยาวขึ้นบรรทัดใหม่ทั้งป้าย ไม่แยกป้ายไปบรรทัดเดียว */}
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {deviceName}
                        <BorrowBadge
                          dueDate={item.due_date}
                          returnedAt={item.returned_at}
                        />
                      </span>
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
                        onDelete={canManage && isActive ? () => openReturn(item) : undefined}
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
                ...(viewing.due_date
                  ? [
                      {
                        label: "กำหนดคืน (ยืม)",
                        value: (
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            {viewing.due_date}
                            <BorrowBadge
                              dueDate={viewing.due_date}
                              returnedAt={viewing.returned_at}
                            />
                          </span>
                        ),
                        icon: CalendarIcon,
                      },
                    ]
                  : []),
                ...(viewing.request_no && viewing.request_type
                  ? [
                      {
                        label: "จับคู่จากใบ",
                        value: `ใบ${REQUEST_TYPE_LABEL[viewing.request_type]} ${viewing.request_no}`,
                        icon: FileTextIcon,
                      },
                    ]
                  : []),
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
              className={inputClass()}
            />
          </label>
        </ConfirmDialog>
      )}
    </>
  );
}
