"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  reviewDeviceRequest,
  signedDocumentUrl,
  type Device,
  type DeviceRequest,
  type ReceiptInput,
  type RequestStatus,
  type ReviewStatus,
} from "@/lib/api";
import {
  DOC_STATUSES,
  DOC_STATUS_LABEL,
  DOC_STATUS_STYLE,
  REQUEST_STATUS_LABEL,
  REQUEST_TYPE_LABEL,
  approvalDisplay,
  docStatusOf,
  hasReceipt,
  type DocStatus,
} from "@/lib/constants";
import { errorMessage } from "@/lib/utils";
import { ConfirmDialog, DialogSubject } from "../components/confirm-dialog";
import { Field, TextInput, inputClass } from "../components/form-fields";
import { ALL, useRefreshOnReturn, useServerState, useTableList } from "../components/hooks";
import { CheckCircleIcon, EyeIcon, FileTextIcon, PrinterIcon, XIcon } from "../components/icons";
import { FilterToolbarCard, TableCardShell } from "../components/management-views";
import { formatDate } from "../request/format";
import { DevicePicker, deviceLabel, deviceSpec } from "./device-picker";
import { ReviewInfo } from "../request/review-info";

/* ========================================================================== */
/* หน้าจัดการใบเบิกอุปกรณ์ (ฝ่าย IT)                                               */
/* - สถานะหลักคือสถานะเอกสาร: รอเอกสาร / เอกสารครบถ้วน / ยกเลิกการขอ               */
/* - อนุมัติได้ทันทีไม่ต้องรอเอกสารครบ พร้อมกรอกรายละเอียดใบรับ ไม่อนุมัติต้องมีเหตุผล     */
/* - หลังอนุมัติ ผู้ขอพิมพ์ใบรับไปเซ็นแล้วอัปโหลดกลับ (เอกสารครบ = ใบเบิก + ใบรับที่เซ็น)   */
/* - ไม่มีปุ่มยกเลิก (ยกเลิกได้เฉพาะผู้ขอเอง)                                        */
/* ========================================================================== */

const DOC_CARD: Record<DocStatus, string> = {
  WAIT_REQUEST: "border-amber-500/40 text-amber-700 dark:text-amber-300",
  WAIT_APPROVAL: "border-sky-500/40 text-sky-700 dark:text-sky-300",
  WAIT_RECEIPT: "border-violet-500/40 text-violet-700 dark:text-violet-300",
  COMPLETE: "border-emerald-500/40 text-emerald-700 dark:text-emerald-300",
  REJECTED: "border-rose-500/40 text-rose-700 dark:text-rose-300",
  CANCELLED: "border-slate-400/40 text-slate-600 dark:text-slate-300",
};

/** ตัวกรองการอนุมัติ (ใบที่ยกเลิกแล้วไม่มีผลอนุมัติ) */
const APPROVAL_FILTER: RequestStatus[] = ["PENDING", "APPROVED", "REJECTED"];

/** รออนุมัติขึ้นก่อน ใบที่ยกเลิกอยู่ท้ายสุด */
const APPROVAL_ORDER: Record<RequestStatus, number> = {
  PENDING: 0,
  APPROVED: 1,
  REJECTED: 2,
  CANCELLED: 3,
};

const REVIEW: Record<
  ReviewStatus,
  { tone: "success" | "warning"; title: string; confirm: string; busy: string; noteRequired: boolean }
> = {
  APPROVED: {
    tone: "success",
    title: "อนุมัติใบขอเบิกนี้?",
    confirm: "อนุมัติ",
    busy: "กำลังอนุมัติ...",
    noteRequired: false,
  },
  REJECTED: {
    tone: "warning",
    title: "ไม่อนุมัติใบขอเบิกนี้?",
    confirm: "ไม่อนุมัติ",
    busy: "กำลังบันทึก...",
    noteRequired: true,
  },
};

type ReceiptForm = Record<keyof ReceiptInput, string>;

const EMPTY_RECEIPT: ReceiptForm = {
  receipt_device_name: "",
  receipt_brand: "",
  receipt_model: "",
  receipt_serial: "",
  receipt_code: "",
  receipt_spec: "",
  receipt_upgrade_items: "",
};

/** ช่องรายละเอียดเครื่องในใบรับ (ใบเบิก) ความยาวตรงกับ API */
const DEVICE_FIELDS: { key: keyof ReceiptInput; label: string; max: number; placeholder?: string; wide?: boolean }[] = [
  { key: "receipt_device_name", label: "ชื่ออุปกรณ์", max: 150, placeholder: "กดเพื่อเลือกอุปกรณ์ที่ว่าง หรือพิมพ์ชื่อเอง", wide: true },
  { key: "receipt_brand", label: "ยี่ห้อ", max: 100 },
  { key: "receipt_model", label: "รุ่น", max: 100 },
  { key: "receipt_serial", label: "S/N / S/T", max: 100 },
  { key: "receipt_code", label: "CODE", max: 100 },
  {
    key: "receipt_spec",
    label: "สเปคเครื่อง",
    max: 255,
    placeholder: "เช่น Intel Core i7-12700F, RAM 32 GB, SSD 512 GB",
    wide: true,
  },
];

const UPGRADE_ITEMS_MAX = 300;

/** คำขอ เช่น "ขอเบิก Notebook" (ใบรุ่นเก่ามีจำนวนต่อท้าย) */
const requestSummary = (r: DeviceRequest) =>
  `ขอ${REQUEST_TYPE_LABEL[r.request_type]} ${r.device_type}${r.quantity ? ` × ${r.quantity}` : ""}`;

export function HandleRequestsView({
  requests,
  freeDevices,
}: {
  requests: DeviceRequest[];
  /** อุปกรณ์ว่างในคลัง ให้เลือกใส่ใบรับตอนอนุมัติ */
  freeDevices: Device[];
}) {
  const [items, setItems] = useServerState(requests);
  useRefreshOnReturn();
  const router = useRouter();
  const list = useTableList(items, {
    searchText: (r) => [
      r.request_no,
      r.requester_name,
      r.employee_code,
      r.department,
      r.device_type,
      REQUEST_TYPE_LABEL[r.request_type],
      r.details,
      r.programs,
    ],
    filter1: (r, approval) => r.status === approval,
    filter2: (r, doc) => docStatusOf(r) === doc,
    sortBy: (r) => [r.created_at, r.id],
    groupBy: (r) => APPROVAL_ORDER[r.status],
  });

  const [reviewing, setReviewing] = useState<{ request: DeviceRequest; status: ReviewStatus } | null>(
    null,
  );
  const [note, setNote] = useState("");
  const [receipt, setReceipt] = useState<ReceiptForm>(EMPTY_RECEIPT);
  // อุปกรณ์ในคลังที่เลือกใส่ใบรับ (null = พิมพ์เอง)
  const [receiptDevice, setReceiptDevice] = useState<Device | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openReview = (request: DeviceRequest, status: ReviewStatus) => {
    setReviewing({ request, status });
    setNote("");
    // ใบอัพเกรด: ตั้งต้นรายการอัพเกรดจากรายละเอียดที่ผู้ขอกรอก IT แก้ได้
    setReceiptDevice(null);
    setReceipt({
      ...EMPTY_RECEIPT,
      receipt_upgrade_items:
        request.request_type === "UPGRADE" ? (request.details ?? "").slice(0, UPGRADE_ITEMS_MAX) : "",
    });
    setError(null);
  };

  // อุปกรณ์ที่ถูกเลือกใส่ใบรับของใบที่อนุมัติแล้ว (ยังว่างในคลังเพราะไม่ได้จับคู่ให้) เตือนตอนเลือกซ้ำ
  const takenBy = new Map(
    items
      .filter((r) => r.status === "APPROVED" && r.receipt_device_id)
      .map((r) => [r.receipt_device_id as number, r.request_no]),
  );

  const handleReview = async () => {
    if (!reviewing) return;
    const trimmed = note.trim();
    if (REVIEW[reviewing.status].noteRequired && !trimmed) {
      setError("กรุณาระบุเหตุผล");
      return;
    }
    const isUpgrade = reviewing.request.request_type === "UPGRADE";
    const receiptInput = Object.fromEntries(
      Object.entries(receipt).map(([k, v]) => [k, v.trim() || null]),
    ) as ReceiptInput;
    if (reviewing.status === "APPROVED") {
      if (isUpgrade && !receiptInput.receipt_upgrade_items) {
        setError("กรุณากรอกรายการอัพเกรด");
        return;
      }
      if (!isUpgrade && !receiptInput.receipt_device_name) {
        setError("กรุณากรอกชื่ออุปกรณ์สำหรับใบรับ");
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      const saved = await reviewDeviceRequest(
        reviewing.request.id,
        reviewing.status,
        trimmed || null,
        reviewing.status === "APPROVED"
          ? { ...receiptInput, receipt_device_id: isUpgrade ? null : (receiptDevice?.id ?? null) }
          : undefined,
      );
      setItems((all) => all.map((r) => (r.id === saved.id ? saved : r)));
      setReviewing(null);
    } catch (err) {
      setError(errorMessage(err, "บันทึกไม่สำเร็จ"));
      // เช่น ใบถูกดำเนินการไปแล้ว (ข้อมูลในหน้าเก่า) โหลดรายการล่าสุดมาแสดง
      router.refresh();
    } finally {
      setBusy(false);
    }
  };


  return (
    <>
      {/* สรุปจำนวนตามสถานะเอกสาร กดเพื่อกรอง */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {DOC_STATUSES.map((doc) => {
          const n = items.filter((r) => docStatusOf(r) === doc).length;
          const active = list.appliedFilter2 === doc;
          return (
            <button
              key={doc}
              type="button"
              onClick={() => list.applyFilter2(active ? ALL : doc)}
              className={`rounded-xl border bg-card px-4 py-3 text-left shadow-card transition-colors hover:bg-muted/50 ${
                DOC_CARD[doc]
              } ${active ? "ring-2 ring-current" : ""}`}
            >
              <p className="text-xs font-medium">{DOC_STATUS_LABEL[doc]}</p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums text-foreground">{n}</p>
            </button>
          );
        })}
      </div>

      <FilterToolbarCard
        {...list.toolbar}
        queryPlaceholder="ค้นหา เลขที่เอกสาร ชื่อผู้ขอ รหัสพนักงาน หรืออุปกรณ์"
        filter1DefaultLabel="- การอนุมัติ -"
        filter1Options={APPROVAL_FILTER.map((s) => ({ value: s, label: REQUEST_STATUS_LABEL[s] }))}
        filter2DefaultLabel="- สถานะเอกสาร -"
        filter2Options={DOC_STATUSES.map((s) => ({ value: s, label: DOC_STATUS_LABEL[s] }))}
      />

      <TableCardShell {...list.table}>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-foreground">
              <th className="w-14 px-4 py-3 text-center">No.</th>
              <th className="px-4 py-3">เลขที่เอกสาร</th>
              <th className="px-4 py-3">ผู้ขอ</th>
              <th className="px-4 py-3">คำขอ</th>
              <th className="px-4 py-3">สถานะเอกสาร</th>
              <th className="px-4 py-3">การอนุมัติ</th>
              <th className="px-4 py-3 text-center">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70 text-[13px]">
            {list.rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-xs text-muted-foreground">
                  ไม่พบใบขอเบิกที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              list.rows.map((r, idx) => {
                const doc = docStatusOf(r);
                const approval = approvalDisplay(r);
                return (
                  <tr key={r.id} className="align-top transition-colors hover:bg-muted/35">
                    <td className="px-4 py-3 text-center text-muted-foreground">{list.rowNumber(idx)}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-foreground">{r.request_no}</span>
                      <span className="block text-2xs text-muted-foreground">
                        ขอเมื่อ {formatDate(r.created_at)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-foreground">{r.requester_name}</span>
                      <span className="block text-2xs text-muted-foreground">
                        {[r.employee_code, r.department].filter(Boolean).join(" · ")}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-foreground">{requestSummary(r)}</span>
                      {r.status === "APPROVED" && (r.receipt_device_name || r.receipt_upgrade_items) && (
                        <span className="block max-w-64 truncate text-2xs text-muted-foreground">
                          ใบรับ: {r.receipt_device_name ?? r.receipt_upgrade_items}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-medium ${DOC_STATUS_STYLE[doc]}`}>
                        {DOC_STATUS_LABEL[doc]}
                      </span>
                      {doc !== "CANCELLED" && (
                        <span className="mt-1 block whitespace-nowrap text-2xs text-muted-foreground">
                          ใบเบิก: {r.has_signed ? `แนบ ${formatDate(r.signed_uploaded_at)}` : "ยังไม่แนบ"}
                          {hasReceipt(r) && (
                            <>
                              <br />
                              ใบรับ: {r.has_receipt ? `แนบ ${formatDate(r.receipt_uploaded_at)}` : "ยังไม่แนบ"}
                            </>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="max-w-56 px-4 py-3">
                      {approval ? (
                        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-medium ${approval.style}`}>
                          {approval.label}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                      <ReviewInfo request={r} />
                    </td>
                    <td className="px-4 py-3">
                      {/* แสดงทุกแถวให้ปุ่มเรียงตรงกัน ยังไม่มีเอกสาร = กดไม่ได้ */}
                      <div className="grid grid-cols-2 gap-1.5">
                        <ActionLink href={`/request/${r.id}`} icon={FileTextIcon}>
                          ใบเบิก
                        </ActionLink>
                        <ActionLink
                          href={r.has_signed ? signedDocumentUrl(r.id, "signed") : undefined}
                          icon={EyeIcon}
                          external
                          disabledTitle="ผู้ขอยังไม่ได้อัปโหลดใบเบิกที่เซ็นแล้ว"
                        >
                          ใบเบิกที่เซ็น
                        </ActionLink>
                        <ActionLink
                          href={hasReceipt(r) ? `/request/${r.id}/receipt` : undefined}
                          icon={PrinterIcon}
                          disabledTitle="ใบรับพิมพ์ได้หลังอนุมัติ"
                        >
                          ใบรับ
                        </ActionLink>
                        <ActionLink
                          href={r.has_receipt ? signedDocumentUrl(r.id, "receipt") : undefined}
                          icon={EyeIcon}
                          external
                          disabledTitle="ผู้ขอยังไม่ได้อัปโหลดใบรับที่เซ็นแล้ว"
                        >
                          ใบรับที่เซ็น
                        </ActionLink>
                        {r.status === "PENDING" && (
                          <>
                            <button
                              type="button"
                              onClick={() => openReview(r, "APPROVED")}
                              className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md bg-emerald-600 px-2 text-2xs font-medium text-white transition-colors hover:bg-emerald-700"
                            >
                              <CheckCircleIcon size={12} />
                              อนุมัติ
                            </button>
                            <button
                              type="button"
                              onClick={() => openReview(r, "REJECTED")}
                              className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-rose-200 px-2 text-2xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10"
                            >
                              <XIcon size={12} />
                              ไม่อนุมัติ
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </TableCardShell>

      {reviewing && (
        <ConfirmDialog
          tone={REVIEW[reviewing.status].tone}
          title={REVIEW[reviewing.status].title}
          subject={
            <DialogSubject
              title={reviewing.request.request_no}
              subtitle={`${reviewing.request.requester_name} · ${requestSummary(reviewing.request)}`}
            />
          }
          note={
            reviewing.status === "APPROVED" && !reviewing.request.has_signed
              ? "ผู้ขอยังไม่ได้อัปโหลดใบเบิกที่เซ็นแล้ว อัปโหลดตามมาได้หลังอนุมัติ"
              : undefined
          }
          error={error}
          confirmLabel={REVIEW[reviewing.status].confirm}
          busyLabel={REVIEW[reviewing.status].busy}
          cancelLabel="ปิด"
          busy={busy}
          wide={reviewing.status === "APPROVED"}
          onConfirm={handleReview}
          onClose={() => !busy && setReviewing(null)}
        >
          {reviewing.status === "APPROVED" && (
            <ReceiptFields
              upgrade={reviewing.request.request_type === "UPGRADE"}
              value={receipt}
              onChange={(key, v) => setReceipt((f) => ({ ...f, [key]: v }))}
              devices={freeDevices}
              preferType={reviewing.request.device_type}
              takenBy={takenBy}
              picked={receiptDevice}
              onPick={(d) => {
                setReceiptDevice(d);
                // เติมช่องใบรับจากข้อมูลอุปกรณ์ (CODE ไม่มีในข้อมูลอุปกรณ์ คงค่าเดิม แก้ต่อได้ทุกช่อง)
                setReceipt((f) => ({
                  ...f,
                  receipt_device_name: deviceLabel(d).slice(0, 150),
                  receipt_brand: (d.brand ?? "").slice(0, 100),
                  receipt_model: (d.model ?? "").slice(0, 100),
                  receipt_serial: (d.serial_number ?? "").slice(0, 100),
                  receipt_spec: deviceSpec(d).slice(0, 255),
                }));
              }}
              onUnpick={() => setReceiptDevice(null)}
            />
          )}
          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">
              {REVIEW[reviewing.status].noteRequired ? "เหตุผล" : "หมายเหตุ (ถ้ามี)"}
              {REVIEW[reviewing.status].noteRequired && <span className="ml-0.5 text-rose-500">*</span>}
            </span>
            <textarea
              rows={3}
              maxLength={255}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                REVIEW[reviewing.status].noteRequired
                  ? "ผู้ขอจะเห็นเหตุผลนี้ในรายการใบขอเบิกของตัวเอง"
                  : "เช่น ส่งเรื่องขอเบิกกับบริษัทแล้ว"
              }
              className={`${inputClass("sm")} h-auto py-2 leading-relaxed`}
            />
          </label>
        </ConfirmDialog>
      )}
    </>
  );
}

/** รายละเอียดใบรับที่ IT กรอกตอนอนุมัติ (พิมพ์ลงใบรับให้ผู้ขอเซ็น) */
function ReceiptFields({
  upgrade,
  value,
  onChange,
  devices,
  preferType,
  takenBy,
  picked,
  onPick,
  onUnpick,
}: {
  upgrade: boolean;
  value: ReceiptForm;
  onChange: (key: keyof ReceiptInput, v: string) => void;
  devices: Device[];
  preferType: string;
  takenBy: Map<number, string>;
  picked: Device | null;
  onPick: (d: Device) => void;
  onUnpick: () => void;
}) {
  return (
    <fieldset className="rounded-xl border border-border p-4 text-left">
      <legend className="px-1 text-xs font-semibold text-foreground">
        {upgrade ? "ใบรับการอัพเกรด" : "ใบรับคอมพิวเตอร์และอุปกรณ์"}
      </legend>
      {upgrade ? (
        <Field
          label={
            <>
              รายการอัพเกรด
              <span className="ml-1 font-normal text-muted-foreground">
                ({value.receipt_upgrade_items.trim().length}/{UPGRADE_ITEMS_MAX})
              </span>
            </>
          }
          required
        >
          <textarea
            rows={4}
            required
            maxLength={UPGRADE_ITEMS_MAX}
            value={value.receipt_upgrade_items}
            onChange={(e) => onChange("receipt_upgrade_items", e.target.value)}
            placeholder="เช่น เพิ่ม RAM 16 GB เป็น 32 GB, เปลี่ยน SSD 512 GB"
            className={`${inputClass("sm")} h-auto py-2 leading-relaxed`}
          />
        </Field>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {DEVICE_FIELDS.map((f) => (
            <Fragment key={f.key}>
              <Field
                label={f.label}
                required={f.key === "receipt_device_name"}
                className={f.wide ? "sm:col-span-2" : ""}
              >
                {f.key === "receipt_device_name" ? (
                  <DevicePicker
                    devices={devices}
                    preferType={preferType}
                    takenBy={takenBy}
                    value={value.receipt_device_name}
                    maxLength={f.max}
                    placeholder={f.placeholder}
                    onType={(v) => onChange("receipt_device_name", v)}
                    onPick={onPick}
                  />
                ) : (
                  <TextInput
                    size="sm"
                    maxLength={f.max}
                    placeholder={f.placeholder}
                    value={value[f.key]}
                    onChange={(e) => onChange(f.key, e.target.value)}
                  />
                )}
              </Field>
              {f.key === "receipt_device_name" && (
                <p className="-mt-1.5 text-2xs text-muted-foreground sm:col-span-2">
                  {picked ? (
                    <>
                      เลือกจากคลัง: <span className="font-medium text-foreground">{deviceLabel(picked)}</span>
                      {picked.serial_number && ` (S/N ${picked.serial_number})`} · ไม่ได้จับคู่ให้ จับคู่เองที่หน้าจับคู่อุปกรณ์ ·{" "}
                      <button type="button" onClick={onUnpick} className="font-medium text-primary hover:underline">
                        ยกเลิกการเลือก
                      </button>
                    </>
                  ) : (
                    `กดที่ช่องเพื่อเลือกจากอุปกรณ์ที่ว่าง (${devices.length} รายการ) หรือพิมพ์ชื่อเอง`
                  )}
                </p>
              )}
            </Fragment>
          ))}
        </div>
      )}
      <p className="mt-2 text-2xs text-muted-foreground">
        ข้อมูลนี้พิมพ์ลงใบรับ ผู้ขอพิมพ์ใบรับไปเซ็นแล้วอัปโหลดกลับเข้าระบบ
      </p>
    </fieldset>
  );
}

function ActionLink({
  href,
  icon: Icon,
  external,
  disabledTitle,
  children,
}: {
  /** ไม่มี href = ปุ่มกดไม่ได้ (แสดงจาง) */
  href?: string;
  icon: typeof EyeIcon;
  external?: boolean;
  /** ข้อความบอกเหตุผลตอนชี้ที่ปุ่มที่กดไม่ได้ */
  disabledTitle?: string;
  children: React.ReactNode;
}) {
  const className =
    "inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-border px-2 text-2xs font-medium text-foreground transition-colors hover:bg-muted";
  if (!href) {
    return (
      <span
        role="link"
        aria-disabled="true"
        title={disabledTitle}
        className={`${className} cursor-not-allowed opacity-40 hover:bg-transparent`}
      >
        <Icon size={12} />
        {children}
      </span>
    );
  }
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
        <Icon size={12} />
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      <Icon size={12} />
      {children}
    </Link>
  );
}
