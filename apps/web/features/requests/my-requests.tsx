"use client";

import { useState } from "react";
import { useRefreshOnReturn, useServerState } from "@/hooks";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  SIGNED_DOC_ACCEPT,
  SIGNED_DOC_MAX_MB,
  cancelDeviceRequest,
  signedDocumentUrl,
  uploadSignedDocument,
  upgradeDeviceText,
  type DeviceRequest,
  type SignedKind,
} from "@/lib/api";
import {
  DOC_STATUS_LABEL,
  DOC_STATUS_STYLE,
  REQUEST_TYPE_LABEL,
  approvalDisplay,
  canUploadSigned,
  docName,
  docStatusOf,
  hasReceipt,
} from "@/lib/constants";
import { errorMessage } from "@/lib/utils";
import { ConfirmDialog, DialogSubject } from "@/components/ui/confirm-dialog";
import { EyeIcon, FileTextIcon, PrinterIcon, UploadIcon, XIcon } from "@/components/ui/icons";
import { formatDate } from "@/features/requests/format";
import { DocsWaivedInfo, ReviewInfo } from "@/features/requests/review-info";
import { RequestDocModal } from "@/features/requests/request-doc-modal";

const kindLabel = (r: DeviceRequest, kind: SignedKind) => (kind === "signed" ? docName(r) : "ใบรับ");

const btnPrimary =
  "inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md bg-primary px-2 text-2xs font-medium text-primary-foreground transition-colors hover:bg-primary/90";
const btnOutline =
  "inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-border px-2 text-2xs font-medium text-foreground transition-colors hover:bg-muted";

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

  return (
    <section className="rounded-2xl border border-border bg-card shadow-card">
      <div className="border-b border-border px-6 py-4">
        <h2 className="text-sm font-semibold text-foreground">ใบขอของฉัน</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          รอฝ่าย IT ออกใบ แล้วพิมพ์ไปเซ็น อัปโหลดใบที่เซ็นแล้ว
          จากนั้นรอฝ่าย IT อนุมัติ
        </p>
      </div>
      {list.length === 0 ? (
        <p className="px-6 py-8 text-center text-xs text-muted-foreground">
          ยังไม่เคยส่งใบขอ
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/60 text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-semibold">เลขที่เอกสาร</th>
                <th className="px-4 py-2.5 font-semibold">วันที่ขอ</th>
                <th className="px-4 py-2.5 font-semibold">ประเภทคำขอ</th>
                <th className="px-4 py-2.5 font-semibold">
                  ประเภทการเบิก/อัพเกรด
                </th>
                <th className="px-4 py-2.5 font-semibold">สถานะเอกสาร</th>
                <th className="px-4 py-2.5 font-semibold">การอนุมัติ</th>
                <th className="px-4 py-2.5 font-semibold">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.map((r) => {
                const cancelled = r.status === "CANCELLED";
                const pending = r.status === "PENDING";
                // เจ้าของใบเท่านั้นที่ยกเลิก/อัปโหลดได้ (API ตรวจซ้ำอีกชั้น ใบของคนอื่นตอบ 404)
                const isOwner = r.employee_id === userId;
                const doc = docStatusOf(r);
                const approval = approvalDisplay(r);
                const uploadable = isOwner && canUploadSigned(r);
                const receipt = isOwner && hasReceipt(r);
                return (
                  <tr
                    key={r.id}
                    className={`hover:bg-muted/40 ${cancelled ? "text-muted-foreground" : ""}`}
                  >
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => setViewing(r)}
                        title={`กดเพื่อดู${docName(r)}`}
                        className={`font-medium hover:underline ${
                          cancelled
                            ? "text-muted-foreground line-through"
                            : "text-primary"
                        }`}
                      >
                        {r.request_no}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {formatDate(r.created_at)}
                    </td>
                    <td className="px-4 py-2.5">
                      {REQUEST_TYPE_LABEL[r.request_type]}
                    </td>
                    <td className="px-4 py-2.5">
                      {r.device_type}
                      {r.upgrade_device && (
                        <span className="block text-2xs text-muted-foreground">
                          {upgradeDeviceText(r.upgrade_device)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-medium ${DOC_STATUS_STYLE[doc]}`}
                      >
                        {DOC_STATUS_LABEL[doc]}
                      </span>
                      {doc !== "CANCELLED" && (
                        <span className="mt-0.5 block whitespace-nowrap text-2xs text-muted-foreground">
                          {docName(r)}:{" "}
                          {r.has_signed
                            ? `แนบ ${formatDate(r.signed_uploaded_at)}`
                            : "ยังไม่แนบ"}
                          {receipt && (
                            <>
                              <br />
                              ใบรับ:{" "}
                              {r.has_receipt
                                ? `แนบ ${formatDate(r.receipt_uploaded_at)}`
                                : "ยังไม่แนบ"}
                            </>
                          )}
                        </span>
                      )}
                      <DocsWaivedInfo request={r} />
                      {r.status === "PENDING" && !r.has_signed && r.reupload_note && (
                        <span
                          role="alert"
                          className="mt-1 block max-w-60 rounded-md bg-amber-500/10 px-2 py-1 text-2xs text-amber-800 dark:text-amber-300"
                        >
                          ฝ่าย IT ขอให้อัปโหลดใหม่: {r.reupload_note}
                        </span>
                      )}
                    </td>
                    <td className="max-w-52 px-4 py-2.5">
                      {approval ? (
                        <span
                          className={`whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-medium ${approval.style}`}
                        >
                          {approval.label}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                      <ReviewInfo request={r} />
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => setViewing(r)}
                          className={btnOutline}
                        >
                          <FileTextIcon size={12} />
                          ดู{docName(r)}
                        </button>
                        {/* ใบเบิก */}
                        {(uploadable || r.has_signed) && (
                          <div className="flex items-center gap-1.5">
                            <span className="min-w-9 shrink-0 whitespace-nowrap text-2xs text-muted-foreground">
                              {docName(r)}
                            </span>
                            {uploadable && (
                              <button
                                type="button"
                                onClick={() => openUpload(r, "signed")}
                                className={btnPrimary}
                              >
                                <UploadIcon size={12} />
                                {r.has_signed ? "อัปโหลดใหม่" : "อัปโหลด"}
                              </button>
                            )}
                            {r.has_signed && (
                              <ViewFile id={r.id} kind="signed" />
                            )}
                          </div>
                        )}
                        {/* ใบรับ: หลัง IT อนุมัติ */}
                        {receipt && (
                          <div className="flex items-center gap-1.5">
                            <span className="w-9 shrink-0 text-2xs text-muted-foreground">
                              ใบรับ
                            </span>
                            <Link
                              href={`/request/${r.id}/receipt`}
                              className={btnOutline}
                            >
                              <PrinterIcon size={12} />
                              พิมพ์
                            </Link>
                            {!(r.docs_locked && r.has_receipt) && (
                              <button
                                type="button"
                                onClick={() => openUpload(r, "receipt")}
                                className={btnPrimary}
                              >
                                <UploadIcon size={12} />
                                {r.has_receipt ? "อัปโหลดใหม่" : "อัปโหลด"}
                              </button>
                            )}
                            {r.has_receipt && (
                              <ViewFile id={r.id} kind="receipt" />
                            )}
                          </div>
                        )}
                        {pending && isOwner && (
                          <button
                            type="button"
                            onClick={() => openCancel(r)}
                            className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-rose-200 px-2 text-2xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10"
                          >
                            <XIcon size={12} />
                            ยกเลิกใบขอ
                          </button>
                        )}
                        {!uploadable && !r.has_signed && doc === "WAIT_ISSUE" && (
                          <span className="block text-2xs text-muted-foreground">รอ IT ออก{docName(r)}</span>
                        )}
                      </div>
                    </td>
                  </tr>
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
      className={btnOutline}
    >
      <EyeIcon size={12} />
      ดูไฟล์
    </a>
  );
}
