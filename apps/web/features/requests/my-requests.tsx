"use client";

import { Fragment, useMemo, useState } from "react";
import { useRefreshOnReturn, useServerState } from "@/hooks";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  SIGNED_DOC_ACCEPT,
  SIGNED_DOC_MAX_MB,
  cancelDeviceRequest,
  signedDocumentUrl,
  transferToText,
  uploadSignedDocument,
  upgradeDeviceText,
  type DeviceRequest,
  type SignedKind,
} from "@/lib/api";
import {
  REQUEST_TYPE_LABEL,
  approvalDisplay,
  canUploadSigned,
  docName,
  docStatusLabel,
  docStatusOf,
  isRepair,
  hasReceipt,
} from "@/lib/constants";
import { errorMessage } from "@/lib/utils";
import { ConfirmDialog, DialogSubject } from "@/components/ui/confirm-dialog";
import {
  AlertTriangleIcon,
  EyeIcon,
  FileTextIcon,
  PrinterIcon,
  UploadIcon,
  XIcon,
} from "@/components/ui/icons";
import { formatDate } from "@/features/requests/format";
import { DocsWaivedInfo, ReviewInfo } from "@/features/requests/review-info";
import { RequestDocModal } from "@/features/requests/request-doc-modal";
import {
  DocStatusPill,
  StepBar,
  TypeBadge,
  btnIcon,
  btnIconDanger,
  btnOutline,
  btnPrimary,
  theadRow,
} from "@/features/requests/request-table-ui";

const kindLabel = (r: DeviceRequest, kind: SignedKind) => (kind === "signed" ? docName(r) : "ใบรับ");

type Tab = "all" | "open" | "done";
const isOpen = (r: DeviceRequest) => r.status === "PENDING";

/**
 * ใบขอเบิกที่เคยส่ง กดเลขที่เอกสารเพื่อเปิดเอกสารพิมพ์ซ้ำได้
 * ขั้นตอน: ส่งคำขอ → รอ IT ออกใบเบิก (ใส่รายละเอียดอุปกรณ์) → พิมพ์ใบเบิกไปเซ็น
 *        → อัปโหลดใบที่เซ็น → รอ IT อนุมัติ
 * ใบเก่าที่อนุมัติก่อนมีขั้นตอนออกใบ ยังพิมพ์/อัปโหลดใบรับแยกได้
 * ใบที่ยังรออนุมัติ ผู้ขออัปโหลดใหม่หรือยกเลิกเองได้ (ใบที่ยกเลิกยังอยู่ในรายการ)
 */
export function MyRequests({
  requests,
  userId,
}: {
  requests: DeviceRequest[];
  /** ผู้ใช้ที่ log in อยู่ ปุ่มยกเลิก/อัปโหลดแสดงเฉพาะใบของคนนี้ */
  userId: number;
}) {
  const router = useRouter();
  // ตามข้อมูลใหม่จาก server (เช่น เพิ่งส่งใบใหม่แล้วกลับมาหน้านี้)
  const [list, setList] = useServerState(requests);
  useRefreshOnReturn();
  const [cancelling, setCancelling] = useState<DeviceRequest | null>(null);
  // ใบที่เปิดดูในหน้าต่างกลางจอ
  const [viewing, setViewing] = useState<DeviceRequest | null>(null);
  const [uploading, setUploading] = useState<{
    request: DeviceRequest;
    kind: SignedKind;
  } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // เริ่มที่ใบที่กำลังดำเนินการ (สิ่งที่ผู้ขอต้องทำต่อ)
  const [tab, setTab] = useState<Tab>("open");

  const replace = (updated: DeviceRequest) =>
    setList((all) => all.map((r) => (r.id === updated.id ? updated : r)));

  const openCancel = (r: DeviceRequest) => {
    setCancelling(r);
    setError(null);
  };

  const openUpload = (r: DeviceRequest, kind: SignedKind) => {
    setUploading({ request: r, kind });
    setFile(null);
    setError(null);
  };

  const closeDialogs = () => {
    if (busy) return;
    setCancelling(null);
    setUploading(null);
  };

  const handleCancel = async () => {
    if (!cancelling) return;
    setBusy(true);
    setError(null);
    try {
      replace(await cancelDeviceRequest(cancelling.id));
      setCancelling(null);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "ยกเลิกใบขอไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  // ตรวจชนิด/ขนาดไฟล์ก่อนส่ง (API ตรวจซ้ำอีกชั้น)
  const pickFile = (f: File | null) => {
    setError(null);
    setFile(null);
    if (!f) return;
    if (!SIGNED_DOC_ACCEPT.split(",").includes(f.type)) {
      setError("รองรับเฉพาะไฟล์ PDF, JPG และ PNG เท่านั้น");
      return;
    }
    if (f.size > SIGNED_DOC_MAX_MB * 1024 * 1024) {
      setError(`ไฟล์ใหญ่เกิน ${SIGNED_DOC_MAX_MB} MB`);
      return;
    }
    setFile(f);
  };

  const handleUpload = async () => {
    if (!uploading) return;
    if (!file) {
      setError("กรุณาเลือกไฟล์เอกสารที่เซ็นแล้ว");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      replace(
        await uploadSignedDocument(uploading.request.id, file, uploading.kind),
      );
      setUploading(null);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "อัปโหลดไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  const subjectOf = (r: DeviceRequest) => (
    <DialogSubject
      title={r.request_no}
      subtitle={`ขอ${REQUEST_TYPE_LABEL[r.request_type]} ${r.device_type}${r.upgrade_device ? ` (${upgradeDeviceText(r.upgrade_device)})` : ""} · ส่งเมื่อ ${formatDate(r.created_at)}`}
    />
  );

  const counts = {
    all: list.length,
    open: list.filter(isOpen).length,
    done: list.filter((r) => !isOpen(r)).length,
  };
  const rows = useMemo(
    () => list.filter((r) => (tab === "all" ? true : tab === "open" ? isOpen(r) : !isOpen(r))),
    [list, tab],
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-6 py-4">
        <div>
          <h2 className="text-sm font-semibold text-foreground">ใบขอของฉัน</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            ส่งคำขอ → ฝ่าย IT ออกใบ → พิมพ์ไปเซ็นแล้วอัปโหลด → ฝ่าย IT อนุมัติ · แจ้งซ่อมไม่ต้องพิมพ์ใบ
          </p>
        </div>
        {list.length > 0 && (
          <div
            role="tablist"
            aria-label="กรองใบขอ"
            className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5"
          >
            {(
              [
                ["all", "ทั้งหมด"],
                ["open", "กำลังดำเนินการ"],
                ["done", "เสร็จสิ้น"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                  tab === key
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
                <span
                  className={`rounded-full px-1.5 text-2xs tabular-nums ${
                    tab === key ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {counts[key]}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      {list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
          <FileTextIcon size={28} className="text-muted-foreground/50" />
          <p className="text-sm font-medium text-foreground">ยังไม่เคยส่งใบขอ</p>
          <p className="text-xs text-muted-foreground">กรอกแบบฟอร์มด้านบนเพื่อส่งคำขอแรก</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left text-[13px]">
            <thead>
              <tr className={theadRow}>
                <th className="px-6 py-3">เอกสาร</th>
                <th className="px-4 py-3">คำขอ</th>
                <th className="px-4 py-3">ความคืบหน้า</th>
                <th className="whitespace-nowrap px-4 py-3">ผลการอนุมัติ</th>
                <th className="px-6 py-3 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-xs text-muted-foreground">
                    {tab === "open" ? "ไม่มีใบขอที่กำลังดำเนินการ" : "ยังไม่มีใบขอที่เสร็จสิ้น"}
                  </td>
                </tr>
              )}
              {rows.map((r) => {
                const cancelled = r.status === "CANCELLED";
                const closed = r.status === "CANCELLED" || r.status === "REJECTED";
                const pending = r.status === "PENDING";
                // เจ้าของใบเท่านั้นที่ยกเลิก/อัปโหลดได้ (API ตรวจซ้ำอีกชั้น ใบของคนอื่นตอบ 404)
                const isOwner = r.employee_id === userId;
                const doc = docStatusOf(r);
                const approval = approvalDisplay(r);
                const uploadable = isOwner && canUploadSigned(r);
                const receipt = isOwner && hasReceipt(r);
                const reupload = pending && !r.has_signed && !!r.reupload_note;
                // ใบแจ้งซ่อมไม่มีเอกสาร
                const repair = isRepair(r);
                return (
                  <Fragment key={r.id}>
                    <tr
                      className={`align-top transition-colors hover:bg-muted/30 ${
                        reupload ? "" : "border-b border-border/70"
                      } ${cancelled ? "text-muted-foreground" : ""}`}
                    >
                      {/* เอกสาร */}
                      <td className="px-6 py-4">
                        {repair ? (
                          <span
                            className={`whitespace-nowrap font-mono text-[13px] font-semibold tracking-tight ${
                              cancelled ? "text-muted-foreground line-through" : "text-foreground"
                            }`}
                          >
                            {r.request_no}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setViewing(r)}
                            title={`กดเพื่อดู${docName(r)}`}
                            className={`whitespace-nowrap font-mono text-[13px] font-semibold tracking-tight hover:underline ${
                              cancelled ? "text-muted-foreground line-through" : "text-primary"
                            }`}
                          >
                            {r.request_no}
                          </button>
                        )}
                        <span className="mt-1 block whitespace-nowrap text-2xs text-muted-foreground">
                          {repair ? "แจ้งเมื่อ" : "ขอเมื่อ"} {formatDate(r.created_at)}
                        </span>
                      </td>

                      {/* คำขอ */}
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <TypeBadge type={r.request_type} />
                          <span className="font-medium text-foreground">{r.device_type}</span>
                        </div>
                        {r.request_type === "TRANSFER" ? (
                          <span className="mt-1 block max-w-72 truncate text-2xs text-muted-foreground">
                            {r.quantity ?? 0} เครื่อง · โอนให้ {transferToText(r)}
                          </span>
                        ) : (
                          r.upgrade_device && (
                            <span className="mt-1 block max-w-72 truncate text-2xs text-muted-foreground">
                              {upgradeDeviceText(r.upgrade_device)}
                            </span>
                          )
                        )}
                        {r.return_due && (
                          <span className="mt-0.5 block text-2xs text-muted-foreground">
                            กำหนดคืน {formatDate(r.return_due)}
                          </span>
                        )}
                        {repair && r.details && (
                          <span className="mt-0.5 block max-w-72 truncate text-2xs text-muted-foreground" title={r.details}>
                            อาการ: {r.details}
                          </span>
                        )}
                      </td>

                      {/* ความคืบหน้า */}
                      <td className="w-60 px-4 py-4">
                        <DocStatusPill doc={doc} label={docStatusLabel(r, doc)} />
                        {!closed && (
                          <StepBar request={r} />
                        )}
                        {repair && r.repair_accepted_at && (
                          <span className="block whitespace-nowrap text-2xs text-muted-foreground">
                            IT รับเรื่อง {formatDate(r.repair_accepted_at)}
                            {r.repair_accepted_by_name && ` · ${r.repair_accepted_by_name}`}
                          </span>
                        )}
                        {!closed && r.has_signed && (
                          <span className="block whitespace-nowrap text-2xs text-muted-foreground">
                            แนบ{docName(r)} {formatDate(r.signed_uploaded_at)}
                          </span>
                        )}
                        {receipt && (
                          <span className="mt-1 block text-2xs text-muted-foreground">
                            ใบรับ:{" "}
                            {r.has_receipt ? `แนบ ${formatDate(r.receipt_uploaded_at)}` : "ยังไม่แนบ"}
                          </span>
                        )}
                        <DocsWaivedInfo request={r} />
                      </td>

                      {/* ผลการอนุมัติ */}
                      <td className="min-w-48 max-w-60 px-4 py-4">
                        {approval && !pending ? (
                          <span
                            className={`whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-medium ${approval.style}`}
                          >
                            {approval.label}
                          </span>
                        ) : cancelled ? (
                          <span className="text-2xs font-medium text-muted-foreground">ยกเลิกแล้ว</span>
                        ) : (
                          <span className="text-2xs text-muted-foreground">รอดำเนินการ</span>
                        )}
                        <ReviewInfo request={r} />
                      </td>

                      {/* จัดการ */}
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {uploadable && (
                            <button
                              type="button"
                              onClick={() => openUpload(r, "signed")}
                              className={btnPrimary}
                            >
                              <UploadIcon size={13} />
                              {r.has_signed ? "อัปโหลดใหม่" : `อัปโหลด${docName(r)}`}
                            </button>
                          )}
                          {!repair && (
                            <button
                              type="button"
                              onClick={() => setViewing(r)}
                              title={`ดู/พิมพ์${docName(r)}`}
                              aria-label={`ดู${docName(r)} ${r.request_no}`}
                              className={btnIcon}
                            >
                              <FileTextIcon size={15} />
                            </button>
                          )}
                          {r.has_signed && <ViewFile id={r.id} kind="signed" />}
                          {pending && isOwner && (
                            <button
                              type="button"
                              onClick={() => openCancel(r)}
                              title={repair ? "ยกเลิกใบแจ้งซ่อม" : "ยกเลิกใบขอ"}
                              aria-label={`ยกเลิกใบขอ ${r.request_no}`}
                              className={btnIconDanger}
                            >
                              <XIcon size={15} />
                            </button>
                          )}
                        </div>
                        {/* ใบรับแบบเดิม: หลัง IT อนุมัติ */}
                        {receipt && (
                          <div className="mt-1.5 flex items-center justify-end gap-1.5">
                            <span className="text-2xs text-muted-foreground">ใบรับ</span>
                            <Link
                              href={`/request/${r.id}/receipt`}
                              title="พิมพ์ใบรับ"
                              aria-label="พิมพ์ใบรับ"
                              className={btnIcon}
                            >
                              <PrinterIcon size={15} />
                            </Link>
                            {!(r.file_locked && r.has_receipt) && (
                              <button
                                type="button"
                                onClick={() => openUpload(r, "receipt")}
                                className={btnOutline}
                              >
                                <UploadIcon size={13} />
                                {r.has_receipt ? "อัปโหลดใหม่" : "อัปโหลด"}
                              </button>
                            )}
                            {r.has_receipt && <ViewFile id={r.id} kind="receipt" />}
                          </div>
                        )}
                      </td>
                    </tr>
                    {reupload && (
                      <tr className="border-b border-border/70">
                        <td colSpan={5} className="px-6 pb-4 pt-0">
                          <div
                            role="alert"
                            className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
                          >
                            <AlertTriangleIcon size={14} className="mt-0.5 shrink-0" />
                            <span>
                              <span className="font-semibold">ฝ่าย IT ขอให้อัปโหลด{docName(r)}ที่เซ็นใหม่</span>
                              {" · "}
                              {r.reupload_note}
                              {r.reupload_by_name && (
                                <span className="text-amber-700/80 dark:text-amber-300/70">
                                  {" "}
                                  ({r.reupload_by_name}
                                  {r.reupload_at && ` · ${formatDate(r.reupload_at)}`})
                                </span>
                              )}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {uploading && (
        <ConfirmDialog
          tone="info"
          icon={UploadIcon}
          title={`อัปโหลด${kindLabel(uploading.request, uploading.kind)}ที่เซ็นแล้ว${
            (
              uploading.kind === "signed"
                ? uploading.request.has_signed
                : uploading.request.has_receipt
            )
              ? " (แทนไฟล์เดิม)"
              : ""
          }`}
          description={
            uploading.kind === "signed"
              ? "อัปโหลดใบที่ลงลายมือชื่อแล้ว ส่งให้ฝ่าย IT ตรวจสอบ เซ็นส่งมอบ และอนุมัติ"
              : "อัปโหลดใบรับที่ลงลายมือชื่อแล้ว เมื่อได้รับอุปกรณ์เรียบร้อย"
          }
          subject={subjectOf(uploading.request)}
          error={error}
          confirmLabel="อัปโหลดและส่งให้ IT"
          busyLabel="กำลังอัปโหลด..."
          busy={busy}
          onConfirm={handleUpload}
          onClose={closeDialogs}
        >
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">
              ไฟล์เอกสาร<span className="ml-0.5 text-rose-500">*</span>
            </span>
            <input
              type="file"
              accept={SIGNED_DOC_ACCEPT}
              onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              className="block w-full cursor-pointer rounded-lg border border-border bg-background text-xs text-foreground file:mr-3 file:cursor-pointer file:border-0 file:bg-muted file:px-3 file:py-2.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted/70"
            />
            <span className="mt-1 block text-2xs text-muted-foreground">
              PDF, JPG หรือ PNG ขนาดไม่เกิน {SIGNED_DOC_MAX_MB} MB
              {file &&
                ` · เลือกแล้ว: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`}
            </span>
          </label>
        </ConfirmDialog>
      )}

      {viewing && <RequestDocModal request={viewing} onClose={() => setViewing(null)} />}

      {cancelling && (
        <ConfirmDialog
          tone="danger"
          title="ยกเลิกใบขอนี้?"
          description="ใบขอจะถูกยกเลิกและส่งต่อให้ IT ไม่ได้อีก แต่ยังเก็บไว้ในรายการเป็นประวัติ ยกเลิกแล้วเปลี่ยนกลับไม่ได้"
          subject={subjectOf(cancelling)}
          error={error}
          confirmLabel="ยกเลิกใบขอ"
          busyLabel="กำลังยกเลิก..."
          cancelLabel="ไม่ยกเลิก"
          busy={busy}
          onConfirm={handleCancel}
          onClose={closeDialogs}
        />
      )}
    </section>
  );
}

/** เปิดไฟล์ที่เซ็นแล้วในแท็บใหม่ */
function ViewFile({ id, kind }: { id: number; kind: SignedKind }) {
  return (
    <a
      href={signedDocumentUrl(id, kind)}
      target="_blank"
      rel="noopener noreferrer"
      title={`เปิด${kind === "signed" ? "ใบ" : "ใบรับ"}ที่เซ็นแล้ว`}
      aria-label={`เปิด${kind === "signed" ? "ใบ" : "ใบรับ"}ที่เซ็นแล้ว`}
      className={btnIcon}
    >
      <EyeIcon size={15} />
    </a>
  );
}
