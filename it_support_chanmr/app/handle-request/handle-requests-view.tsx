"use client";

import { useState } from "react";
import Link from "next/link";
import {
  reviewDeviceRequest,
  signedDocumentUrl,
  type DeviceRequest,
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
  type DocStatus,
} from "@/lib/constants";
import { errorMessage } from "@/lib/utils";
import { ConfirmDialog, DialogSubject } from "../components/confirm-dialog";
import { inputClass } from "../components/form-fields";
import { ALL, useTableList } from "../components/hooks";
import { CheckCircleIcon, EyeIcon, FileTextIcon, XIcon } from "../components/icons";
import { FilterToolbarCard, TableCardShell } from "../components/management-views";
import { formatDate } from "../request/format";
import { ReviewInfo } from "../request/review-info";

/* ========================================================================== */
/* หน้าจัดการใบเบิกอุปกรณ์ (ฝ่าย IT)                                               */
/* - สถานะหลักคือสถานะเอกสาร: รอเอกสาร / เอกสารครบถ้วน / ยกเลิกการขอ               */
/* - อนุมัติได้ทันทีไม่ต้องรอเอกสารครบ ไม่อนุมัติต้องมีเหตุผล                          */
/* - ไม่มีปุ่มยกเลิก (ยกเลิกได้เฉพาะผู้ขอเอง)                                        */
/* ========================================================================== */

const DOC_CARD: Record<DocStatus, string> = {
  WAITING: "border-amber-500/40 text-amber-700 dark:text-amber-300",
  COMPLETE: "border-emerald-500/40 text-emerald-700 dark:text-emerald-300",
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

export function HandleRequestsView({ requests }: { requests: DeviceRequest[] }) {
  const [items, setItems] = useState(requests);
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openReview = (request: DeviceRequest, status: ReviewStatus) => {
    setReviewing({ request, status });
    setNote("");
    setError(null);
  };

  const handleReview = async () => {
    if (!reviewing) return;
    const trimmed = note.trim();
    if (REVIEW[reviewing.status].noteRequired && !trimmed) {
      setError("กรุณาระบุเหตุผล");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const saved = await reviewDeviceRequest(reviewing.request.id, reviewing.status, trimmed || null);
      setItems((all) => all.map((r) => (r.id === saved.id ? saved : r)));
      setReviewing(null);
    } catch (err) {
      setError(errorMessage(err, "บันทึกไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  const reviewingDoc = reviewing && docStatusOf(reviewing.request);

  return (
    <>
      {/* สรุปจำนวนตามสถานะเอกสาร กดเพื่อกรอง */}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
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
              <th className="px-4 py-3">ต้องการใช้</th>
              <th className="px-4 py-3">สถานะเอกสาร</th>
              <th className="px-4 py-3">การอนุมัติ</th>
              <th className="px-4 py-3 text-center">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70 text-[13px]">
            {list.rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-xs text-muted-foreground">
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
                      <span className="font-medium text-foreground">
                        {REQUEST_TYPE_LABEL[r.request_type]} {r.device_type} × {r.quantity}
                      </span>
                      {r.return_due && (
                        <span className="block text-2xs text-muted-foreground">
                          กำหนดคืน {formatDate(r.return_due)}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{formatDate(r.needed_date)}</td>
                    <td className="px-4 py-3">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-medium ${DOC_STATUS_STYLE[doc]}`}>
                        {DOC_STATUS_LABEL[doc]}
                      </span>
                      {r.signed_uploaded_at && doc !== "CANCELLED" && (
                        <span className="mt-1 block text-2xs text-muted-foreground">
                          แนบเมื่อ {formatDate(r.signed_uploaded_at)}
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
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        <ActionLink href={`/request/${r.id}`} icon={FileTextIcon}>
                          ใบขอเบิก
                        </ActionLink>
                        {r.has_signed && (
                          <ActionLink href={signedDocumentUrl(r.id)} icon={EyeIcon} external>
                            ใบที่เซ็น
                          </ActionLink>
                        )}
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
              subtitle={`${reviewing.request.requester_name} · ${REQUEST_TYPE_LABEL[reviewing.request.request_type]} ${reviewing.request.device_type} × ${reviewing.request.quantity}`}
            />
          }
          note={
            reviewing.status === "APPROVED" && reviewingDoc === "WAITING"
              ? "ใบนี้ยังรอเอกสาร ผู้ขออัปโหลดใบที่เซ็นแล้วตามมาได้หลังอนุมัติ"
              : undefined
          }
          error={error}
          confirmLabel={REVIEW[reviewing.status].confirm}
          busyLabel={REVIEW[reviewing.status].busy}
          cancelLabel="ปิด"
          busy={busy}
          onConfirm={handleReview}
          onClose={() => !busy && setReviewing(null)}
        >
          <label className="block">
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

function ActionLink({
  href,
  icon: Icon,
  external,
  children,
}: {
  href: string;
  icon: typeof EyeIcon;
  external?: boolean;
  children: React.ReactNode;
}) {
  const className =
    "inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-border px-2 text-2xs font-medium text-foreground transition-colors hover:bg-muted";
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
