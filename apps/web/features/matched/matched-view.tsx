"use client";

import { useState } from "react";
import {
  type DeviceAssignmentRow,
  type DueChange,
  type Employee,
  type ReturnCondition,
  type SettingOption,
  getDueChanges,
  updateAssignment,
  updateDueDate,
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
  MapPinIcon,
  PencilIcon,
  Undo2Icon,
  UserIcon,
} from "@/components/ui/icons";
import { DetailDialog } from "@/components/ui/detail-dialog";
import { inputClass } from "@/components/ui/form-fields";
import { useTableList } from "@/hooks";
import { downloadXlsx, oldestFirst } from "@/lib/xlsx";
import { ASSIGNMENT_EXPORT_COLUMNS } from "@/lib/export-columns";
import {
  REQUEST_TYPE_LABEL,
  RETURN_CONDITIONS,
  SITE_BADGE,
  borrowDue,
  holderName,
  optionValues,
  returnConditionOf,
} from "@/lib/constants";
import { SiteReturnDialog } from "@/features/matched/site-return-dialog";
import { RequesterInput } from "@/features/pairing/requester-input";
import { BorrowBadge } from "@/components/ui/borrow-badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { dayFromToday, errorMessage, nullIfBlank, today } from "@/lib/utils";

const rowStatus = (d: DeviceAssignmentRow) =>
  d.returned_at === null ? "ACTIVE" : "RETURNED";

/** พนักงานออกแล้วแต่เครื่องยังไม่ถูกบันทึกคืน (IT ต้องตามเครื่อง) */
/** ป้ายสถานะในตาราง (สีเดียวกับหน้ารายชื่ออุปกรณ์/พนักงาน) */
const ASSIGN_STATUS = {
  ACTIVE: { label: "กำลังใช้งาน", tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  RETURNED: { label: "คืนแล้ว", tone: "bg-slate-500/10 text-slate-600 dark:text-slate-400" },
} as const;

const leftUnreturned = (d: DeviceAssignmentRow) =>
  d.returned_at === null && d.employee_status === "INACTIVE";

/** วันที่คืนได้ถึงวันนี้ (จับคู่ล่วงหน้าแล้วคืนก่อนถึงวันเบิก = ใช้วันที่เบิก) */
const maxReturnDate = (d: DeviceAssignmentRow) =>
  d.assigned_at > today() ? d.assigned_at : today();

/** เลื่อนกำหนดคืนได้ไม่เกิน 1 ปีจากวันนี้ (กำหนดคืนเดิมไกลกว่านั้น = ถึงวันเดิม) */
const maxDueDate = (d: DeviceAssignmentRow) => {
  const limit = dayFromToday(365);
  return d.due_date && d.due_date > limit ? d.due_date : limit;
};

/** ตัวกรองสถานะ: กำลังใช้งาน / คืนแล้ว / ยืมอยู่ / เกินกำหนดคืน / ออกแล้วยังไม่คืน */
const matchStatus = (d: DeviceAssignmentRow, status: string) => {
  if (status === "BORROWED") return !!borrowDue(d.due_date, d.returned_at);
  if (status === "OVERDUE") return !!borrowDue(d.due_date, d.returned_at)?.overdue;
  if (status === "LEFT") return leftUnreturned(d);
  if (status === "SITE") return !!d.site_location && d.returned_at === null;
  return rowStatus(d) === status;
};


export function MatchedView({
  deviceAssign,
  settings,
  canManage,
  employees = [],
}: {
  deviceAssign: DeviceAssignmentRow[];
  settings: SettingOption[];
  /** IT: รายชื่อพนักงานให้เลือกเป็นผู้ร้องขอของไซต์งาน */
  employees?: Employee[];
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
      d.site_location,
      d.site_spot,
      d.site_requester,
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
  // รับคืนจากไซต์ทีละเครื่อง: สภาพตอนรับ
  const [returnCondition, setReturnCondition] = useState<ReturnCondition>("GOOD");
  // รับคืนจากไซต์ทีละหลายเครื่อง
  const [siteReturnOpen, setSiteReturnOpen] = useState(false);
  const hasSiteDevices = assignments.some((a) => a.site_location && a.returned_at === null);
  const [returnBusy, setReturnBusy] = useState(false);
  const [returnError, setReturnError] = useState<string | null>(null);

  // ประวัติการเปลี่ยนกำหนดคืนของรายการที่เปิดดู (key = id ของรายการ กันผลของรายการก่อนหน้ามาทับ)
  const [dueChanges, setDueChanges] = useState<{
    id: number;
    rows: DueChange[] | "error";
  } | null>(null);
  const openView = (item: DeviceAssignmentRow) => {
    setViewing(item);
    if (!item.due_date) return;
    getDueChanges(item.id)
      .then((rows) => setDueChanges({ id: item.id, rows }))
      .catch(() => setDueChanges({ id: item.id, rows: "error" }));
  };
  const viewChanges = dueChanges?.id === viewing?.id ? dueChanges?.rows : undefined;

  // IT เปลี่ยนกำหนดคืนของการยืม (เช่น ผู้ยืมโทรขอยืมต่อ)
  const [dueEditing, setDueEditing] = useState<DeviceAssignmentRow | null>(null);
  const [newDue, setNewDue] = useState("");
  const [dueReason, setDueReason] = useState("");
  const [dueBusy, setDueBusy] = useState(false);
  const [dueError, setDueError] = useState<string | null>(null);
  const openDue = (item: DeviceAssignmentRow) => {
    setNewDue(item.due_date ?? "");
    setDueReason("");
    setDueError(null);
    setDueEditing(item);
  };
  const handleDue = async () => {
    if (!dueEditing) return;
    if (newDue === dueEditing.due_date) {
      setDueError("กรุณาเลือกกำหนดคืนวันใหม่");
      return;
    }
    if (!dueReason.trim()) {
      setDueError("กรุณาระบุเหตุผล");
      return;
    }
    setDueBusy(true);
    setDueError(null);
    try {
      const saved = await updateDueDate(dueEditing.id, newDue, dueReason.trim());
      setAssignments((prev) => prev.map((row) => (row.id === saved.id ? saved : row)));
      setDueEditing(null);
    } catch (err) {
      setDueError(errorMessage(err, "เปลี่ยนกำหนดคืนไม่สำเร็จ"));
    } finally {
      setDueBusy(false);
    }
  };

  // IT แก้จุดติดตั้ง ผู้ร้องขอ และหมายเหตุของเครื่องที่อยู่ไซต์ (ไซต์/อุปกรณ์แก้ไม่ได้ ต้องรับคืนแล้วจับคู่ใหม่)
  const [siteEditing, setSiteEditing] = useState<DeviceAssignmentRow | null>(null);
  const [siteForm, setSiteForm] = useState({ spot: "", requester: "", note: "" });
  const [siteBusy, setSiteBusy] = useState(false);
  const [siteError, setSiteError] = useState<string | null>(null);
  const openSiteEdit = (item: DeviceAssignmentRow) => {
    setSiteForm({
      spot: item.site_spot ?? "",
      requester: item.site_requester ?? "",
      note: item.note ?? "",
    });
    setSiteError(null);
    setSiteEditing(item);
  };
  const handleSiteEdit = async () => {
    if (!siteEditing) return;
    setSiteBusy(true);
    setSiteError(null);
    try {
      const saved = await updateAssignment(siteEditing.id, {
        site_spot: nullIfBlank(siteForm.spot),
        site_requester: nullIfBlank(siteForm.requester),
        note: nullIfBlank(siteForm.note),
      });
      setAssignments((prev) => prev.map((row) => (row.id === saved.id ? saved : row)));
      setSiteEditing(null);
    } catch (err) {
      setSiteError(errorMessage(err, "บันทึกไม่สำเร็จ"));
    } finally {
      setSiteBusy(false);
    }
  };

  const openReturn = (item: DeviceAssignmentRow) => {
    setReturnDate(maxReturnDate(item));
    setReturnCondition("GOOD");
    setReturnError(null);
    setReturning(item);
  };

  const handleReturn = async () => {
    if (!returning || !returnDate) return;
    setReturnBusy(true);
    setReturnError(null);

    let saved: DeviceAssignmentRow;
    try {
      saved = await updateAssignment(returning.id, {
        returned_at: returnDate,
        ...(returning.site_location && { return_condition: returnCondition }),
      });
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
          { value: "LEFT", label: "ออกแล้วยังไม่คืน" },
          { value: "SITE", label: "อยู่ที่ไซต์งาน" },
        ]}
        extraActions={
          canManage && hasSiteDevices ? (
            <button
              type="button"
              onClick={() => setSiteReturnOpen(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-violet-500/40 bg-background px-3.5 text-xs font-medium text-violet-700 transition-colors hover:bg-violet-500/10 dark:text-violet-300"
            >
              <Undo2Icon size={14} />
              <span>รับคืนจากไซต์</span>
            </button>
          ) : undefined
        }
        onExport={
          canManage
            ? () => downloadXlsx("ประวัติการเบิกอุปกรณ์", ASSIGNMENT_EXPORT_COLUMNS, oldestFirst(list.allRows))
            : undefined
        }
      />
      <TableCardShell {...list.table}>
        <table className="w-full min-w-[960px] border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-foreground">
              <th className="w-14 px-4 py-3 text-center">No.</th>
              <th className="px-4 py-3">อุปกรณ์</th>
              <th className="w-36 px-4 py-3">ประเภท</th>
              <th className="w-28 px-4 py-3">รหัสพนักงาน</th>
              <th className="px-4 py-3">ผู้ถือ / ไซต์งาน</th>
              <th className="w-36 px-4 py-3">แผนก</th>
              <th className="w-32 px-4 py-3 text-center">สถานะ</th>
              <th className="w-32 px-4 py-3 text-center">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70 text-[13px]">
            {list.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-10 text-center text-xs text-muted-foreground"
                >
                  ไม่พบข้อมูลอุปกรณ์ที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              list.rows.map((item, idx) => {
                const deviceName = item.device_name;
                const employeeFullName = holderName(item);
                const atSite = !!item.site_location;
                const isActive = item.returned_at === null;
                const status = ASSIGN_STATUS[rowStatus(item)];
                const code = item.asset_code ?? item.serial_number;
                return (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-muted/35"
                  >
                    <td className="px-4 py-3 text-center text-muted-foreground">
                      {list.rowNumber(idx)}
                    </td>
                    <td className="px-4 py-3">
                      {/* ชื่อยาวขึ้นบรรทัดใหม่ทั้งป้าย ไม่แยกป้ายไปบรรทัดเดียว */}
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-foreground">
                        {deviceName}
                        <BorrowBadge
                          dueDate={item.due_date}
                          returnedAt={item.returned_at}
                        />
                      </span>
                      {code && (
                        <span className="block font-mono text-[11px] text-muted-foreground">
                          {code}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {item.device_type}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {item.employee_code ?? "-"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-foreground">
                        {atSite ? item.site_location : employeeFullName}
                        {atSite && <SiteBadge />}
                        {leftUnreturned(item) && <LeftBadge />}
                      </span>
                      {atSite && item.site_spot && (
                        <span className="block text-[11px] text-muted-foreground">
                          {item.site_spot}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {item.department ?? "-"}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <StatusBadge label={status.label} tone={status.tone} />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <RowActions
                        label={`${deviceName} - ${employeeFullName}`}
                        onView={() => openView(item)}
                        // แก้ได้เฉพาะกำหนดคืนของการยืมที่ยังไม่คืน
                        // แก้ได้: กำหนดคืนของการยืม · จุดติดตั้ง/ผู้ร้องขอของไซต์งาน (เฉพาะที่ยังไม่คืน)
                        onEdit={
                          canManage && isActive && item.due_date
                            ? () => openDue(item)
                            : canManage && isActive && atSite
                              ? () => openSiteEdit(item)
                              : undefined
                        }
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
          subtitle={
            viewing.site_location
              ? `${holderName(viewing)}${viewing.site_spot ? ` · ${viewing.site_spot}` : ""}`
              : `${holderName(viewing)} · ${viewing.employee_code}`
          }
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
                ...(viewing.return_condition
                  ? [
                      {
                        label: "สภาพตอนรับคืน",
                        value: returnConditionOf(viewing.return_condition)?.label,
                        icon: Undo2Icon,
                      },
                      { label: "ผู้รับคืน", value: viewing.returned_by_name, icon: UserIcon },
                    ]
                  : []),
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
            ...(viewing.due_date && viewChanges && viewChanges.length > 0
              ? [
                  {
                    title: "ประวัติการเปลี่ยนกำหนดคืน",
                    content:
                      viewChanges === "error" ? (
                        <p className="text-xs text-muted-foreground">
                          โหลดประวัติไม่สำเร็จ
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {viewChanges.map((c) => (
                            <li
                              key={c.id}
                              className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground"
                            >
                              <p className="text-sm font-medium text-foreground">
                                {c.old_due} → {c.new_due}
                              </p>
                              <p className="mt-0.5 break-words">เหตุผล: {c.reason}</p>
                              <p className="mt-0.5">
                                {[c.changed_by_name && `โดย ${c.changed_by_name}`, c.changed_at]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </li>
                          ))}
                        </ul>
                      ),
                  },
                ]
              : []),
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
            viewing.site_location
              ? {
                  title: "ไซต์งาน (ไม่มีคนเซ็นรับ)",
                  fields: [
                    { label: "ไซต์งาน", value: viewing.site_location, icon: MapPinIcon },
                    { label: "จุดติดตั้ง", value: viewing.site_spot, icon: MapPinIcon },
                    { label: "ผู้ร้องขอ", value: viewing.site_requester, icon: UserIcon, wide: true },
                  ],
                }
              : {
              title: "ผู้ถือครอง",
              fields: [
                {
                  label: "ชื่อ-นามสกุล",
                  value: (
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      {viewing.first_name} {viewing.last_name}
                      {leftUnreturned(viewing) && <LeftBadge />}
                    </span>
                  ),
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
      {dueEditing && (
        <ConfirmDialog
          tone="info"
          icon={CalendarIcon}
          title="เปลี่ยนกำหนดคืน?"
          subject={
            <DialogSubject
              badge={dueEditing.device_type.slice(0, 2)}
              title={dueEditing.device_name}
              subtitle={`${holderName(dueEditing)} · กำหนดคืนเดิม ${dueEditing.due_date}`}
            />
          }
          note="ระบบเก็บวันเดิม วันใหม่ เหตุผล และชื่อคุณไว้ในประวัติ"
          error={dueError}
          busy={dueBusy}
          busyLabel="กำลังบันทึก..."
          confirmLabel="บันทึกกำหนดคืน"
          onConfirm={handleDue}
          onClose={() => setDueEditing(null)}
        >
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">
              กำหนดคืนใหม่
            </span>
            <input
              type="date"
              required
              min={dueEditing.assigned_at > today() ? dueEditing.assigned_at : today()}
              max={maxDueDate(dueEditing)}
              value={newDue}
              onChange={(e) => setNewDue(e.target.value)}
              className={inputClass()}
            />
          </label>
          <label className="mt-3 block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">
              เหตุผล<span className="ml-0.5 text-rose-500">*</span>
            </span>
            <textarea
              rows={2}
              maxLength={255}
              value={dueReason}
              onChange={(e) => setDueReason(e.target.value)}
              placeholder="เช่น ผู้ยืมโทรขอยืมต่ออีก 1 สัปดาห์"
              className={`${inputClass("sm")} h-auto py-2 leading-relaxed`}
            />
          </label>
        </ConfirmDialog>
      )}
      {returning && (
        <ConfirmDialog
          tone="info"
          icon={Undo2Icon}
          title={returning.site_location ? "รับคืนจากไซต์งาน?" : "บันทึกคืนอุปกรณ์?"}
          description={
            returning.site_location
              ? "ไม่ต้องมีคนเซ็น ระบบบันทึกชื่อคุณเป็นผู้รับคืนพร้อมสภาพเครื่อง"
              : "อุปกรณ์จะกลับมาพร้อมให้เบิกใช้งานได้อีกครั้ง"
          }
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
                {returning.site_location ? (
                  <DialogSubject
                    badge="ไซต์"
                    title={returning.site_location}
                    subtitle={[returning.site_spot, `ติดตั้งเมื่อ ${returning.assigned_at}`]
                      .filter(Boolean)
                      .join(" · ")}
                  />
                ) : (
                  <DialogSubject
                    badge={(returning.first_name ?? "").slice(0, 1)}
                    title={holderName(returning)}
                    subtitle={`ผู้ถือครอง · ${returning.employee_code} · เบิกเมื่อ ${returning.assigned_at}`}
                  />
                )}
              </div>
            </div>
          }
          note={
            leftUnreturned(returning)
              ? "พนักงานคนนี้ออกแล้ว บันทึกคืนได้เลยเมื่อได้รับเครื่อง ไม่ต้องมีใบขอคืนหรือลายเซ็น"
              : undefined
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
              max={maxReturnDate(returning)}
              value={returnDate}
              onChange={(e) => setReturnDate(e.target.value)}
              className={inputClass()}
            />
          </label>
          {returning.site_location && (
            <fieldset className="mt-3">
              <legend className="mb-1.5 text-xs font-semibold text-foreground">สภาพตอนรับ</legend>
              <div className="grid grid-cols-3 gap-2">
                {RETURN_CONDITIONS.map((c) => (
                  <label
                    key={c.value}
                    className={`cursor-pointer rounded-lg border px-3 py-2 text-xs transition-colors ${
                      returnCondition === c.value
                        ? `${c.tone} border-transparent font-semibold`
                        : "border-border text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    <input
                      type="radio"
                      name="return-condition"
                      className="sr-only"
                      checked={returnCondition === c.value}
                      onChange={() => setReturnCondition(c.value)}
                    />
                    <span className="block">{c.label}</span>
                    <span className="mt-0.5 block text-[10px] font-normal opacity-80">{c.hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </ConfirmDialog>
      )}
      {siteEditing && (
        <ConfirmDialog
          tone="info"
          icon={PencilIcon}
          title="แก้ไขข้อมูลที่ไซต์งาน"
          subject={
            <DialogSubject
              badge="ไซต์"
              title={siteEditing.device_name}
              subtitle={`${siteEditing.site_location} · ติดตั้งเมื่อ ${siteEditing.assigned_at}`}
            />
          }
          note="ย้ายไปไซต์อื่นหรือเปลี่ยนเครื่อง ให้รับคืนจากไซต์เดิมแล้วจับคู่ใหม่"
          error={siteError}
          busy={siteBusy}
          busyLabel="กำลังบันทึก..."
          confirmLabel="บันทึก"
          onConfirm={handleSiteEdit}
          onClose={() => setSiteEditing(null)}
        >
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-foreground">จุดติดตั้ง</span>
              <input
                type="text"
                maxLength={100}
                value={siteForm.spot}
                onChange={(e) => setSiteForm((f) => ({ ...f, spot: e.target.value }))}
                placeholder="เช่น ตู้ไฟชั้น 2 อาคาร B"
                className={inputClass()}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-foreground">ผู้ร้องขอ</span>
              <RequesterInput
                value={siteForm.requester}
                onChange={(requester) => setSiteForm((f) => ({ ...f, requester }))}
                employees={employees}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-foreground">หมายเหตุ</span>
              <input
                type="text"
                maxLength={255}
                value={siteForm.note}
                onChange={(e) => setSiteForm((f) => ({ ...f, note: e.target.value }))}
                className={inputClass()}
              />
            </label>
          </div>
        </ConfirmDialog>
      )}
      {siteReturnOpen && (
        <SiteReturnDialog
          assignments={assignments}
          settings={settings}
          onSaved={(saved) => {
            setAssignments((prev) => prev.map((row) => saved.find((s) => s.id === row.id) ?? row));
            setSiteReturnOpen(false);
          }}
          onClose={() => setSiteReturnOpen(false)}
        />
      )}
    </>
  );
}

/** ป้ายการจับคู่กับไซต์งาน (ไม่มีคนเซ็นรับ) */
function SiteBadge() {
  return (
    <span className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ${SITE_BADGE}`}>
      ไซต์งาน
    </span>
  );
}

/** ป้ายพนักงานออกแล้วแต่ยังไม่คืนเครื่อง */
function LeftBadge() {
  return (
    <span className="inline-block whitespace-nowrap rounded bg-rose-500/10 px-1.5 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
      ออกแล้วยังไม่คืน
    </span>
  );
}
