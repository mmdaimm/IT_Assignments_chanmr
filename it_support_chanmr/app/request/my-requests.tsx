"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  SIGNED_DOC_ACCEPT,
  SIGNED_DOC_MAX_MB,
  cancelDeviceRequest,
  signedDocumentUrl,
  uploadSignedDocument,
  type DeviceRequest,
} from "@/lib/api";
import {
  DOC_STATUS_LABEL,
  DOC_STATUS_STYLE,
  REQUEST_TYPE_LABEL,
  approvalDisplay,
  canUploadSigned,
  docStatusOf,
} from "@/lib/constants";
import { errorMessage } from "@/lib/utils";
import { ConfirmDialog, DialogSubject } from "../components/confirm-dialog";
import { EyeIcon, UploadIcon, XIcon } from "../components/icons";
import { formatDate } from "./format";
import { ReviewInfo } from "./review-info";

/**
 * ใบขอเบิกที่เคยส่ง กดเลขที่เอกสารเพื่อเปิดเอกสารพิมพ์ซ้ำได้
 * ขั้นตอน: พิมพ์ใบไปเซ็น → อัปโหลดใบที่เซ็นแล้ว (ส่งให้ IT ตรวจ)
 * ใบที่ยังรออนุมัติ ผู้ขออัปโหลดใหม่หรือยกเลิกเองได้ (ใบที่ยกเลิกยังอยู่ในรายการ)
 */
export function MyRequests({ requests }: { requests: DeviceRequest[] }) {
  const router = useRouter();
  const [list, setList] = useState(requests);
  const [cancelling, setCancelling] = useState<DeviceRequest | null>(null);
  const [uploading, setUploading] = useState<DeviceRequest | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ข้อมูลจาก server เปลี่ยน (เช่น เพิ่งส่งใบใหม่แล้วกลับมาหน้านี้)
  const [prevRequests, setPrevRequests] = useState(requests);
  if (requests !== prevRequests) {
    setPrevRequests(requests);
    setList(requests);
  }

  const replace = (updated: DeviceRequest) =>
    setList((all) => all.map((r) => (r.id === updated.id ? updated : r)));

  const openCancel = (r: DeviceRequest) => {
    setCancelling(r);
    setError(null);
  };

  const openUpload = (r: DeviceRequest) => {
    setUploading(r);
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
      setError(errorMessage(err, "ยกเลิกใบขอเบิกไม่สำเร็จ"));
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
      replace(await uploadSignedDocument(uploading.id, file));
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
      subtitle={`${REQUEST_TYPE_LABEL[r.request_type]} ${r.device_type} × ${r.quantity} · ต้องการใช้ ${formatDate(r.needed_date)}`}
    />
  );

  return (
    <section className="rounded-2xl border border-border bg-card shadow-card">
      <div className="border-b border-border px-6 py-4">
        <h2 className="text-sm font-semibold text-foreground">ใบขอเบิกของฉัน</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          พิมพ์ใบขอเบิกไปเซ็น แล้วกด &quot;อัปโหลด&quot; ใบที่เซ็นแล้วเพื่อส่งให้ฝ่าย IT ตรวจสอบ
        </p>
      </div>
      {list.length === 0 ? (
        <p className="px-6 py-8 text-center text-xs text-muted-foreground">ยังไม่เคยส่งใบขอเบิก</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/60 text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-semibold">เลขที่เอกสาร</th>
                <th className="px-4 py-2.5 font-semibold">วันที่ขอ</th>
                <th className="px-4 py-2.5 font-semibold">ประเภทคำขอ</th>
                <th className="px-4 py-2.5 font-semibold">อุปกรณ์</th>
                <th className="px-4 py-2.5 text-right font-semibold">จำนวน</th>
                <th className="px-4 py-2.5 font-semibold">ต้องการใช้</th>
                <th className="px-4 py-2.5 font-semibold">สถานะเอกสาร</th>
                <th className="px-4 py-2.5 font-semibold">การอนุมัติ</th>
                <th className="px-4 py-2.5 text-center font-semibold">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.map((r) => {
                const cancelled = r.status === "CANCELLED";
                const pending = r.status === "PENDING";
                const doc = docStatusOf(r);
                const approval = approvalDisplay(r);
                const uploadable = canUploadSigned(r);
                return (
                  <tr key={r.id} className={`hover:bg-muted/40 ${cancelled ? "text-muted-foreground" : ""}`}>
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/request/${r.id}`}
                        className={`font-medium hover:underline ${
                          cancelled ? "text-muted-foreground line-through" : "text-primary"
                        }`}
                      >
                        {r.request_no}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{formatDate(r.created_at)}</td>
                    <td className="px-4 py-2.5">{REQUEST_TYPE_LABEL[r.request_type]}</td>
                    <td className="px-4 py-2.5">{r.device_type}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.quantity}</td>
                    <td className="px-4 py-2.5">{formatDate(r.needed_date)}</td>
                    <td className="px-4 py-2.5">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-medium ${DOC_STATUS_STYLE[doc]}`}>
                        {DOC_STATUS_LABEL[doc]}
                      </span>
                      {doc !== "CANCELLED" && r.signed_uploaded_at && (
                        <span className="mt-0.5 block text-2xs text-muted-foreground">
                          แนบเมื่อ {formatDate(r.signed_uploaded_at)}
                        </span>
                      )}
                    </td>
                    <td className="max-w-52 px-4 py-2.5">
                      {approval ? (
                        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-medium ${approval.style}`}>
                          {approval.label}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                      <ReviewInfo request={r} />
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-center gap-1.5">
                        {uploadable && (
                          <button
                            type="button"
                            onClick={() => openUpload(r)}
                            className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md bg-primary px-2 text-2xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                          >
                            <UploadIcon size={12} />
                            {r.has_signed ? "อัปโหลดใหม่" : "อัปโหลด"}
                          </button>
                        )}
                        {r.has_signed && (
                          <a
                            href={signedDocumentUrl(r.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="เปิดไฟล์ที่เซ็นแล้ว"
                            className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-border px-2 text-2xs font-medium text-foreground transition-colors hover:bg-muted"
                          >
                            <EyeIcon size={12} />
                            ดูไฟล์
                          </a>
                        )}
                        {pending && (
                          <button
                            type="button"
                            onClick={() => openCancel(r)}
                            className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-rose-200 px-2 text-2xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10"
                          >
                            <XIcon size={12} />
                            ยกเลิก
                          </button>
                        )}
                        {!uploadable && !r.has_signed && <span className="text-muted-foreground">-</span>}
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
          title={uploading.has_signed ? "อัปโหลดใบที่เซ็นแล้ว (แทนไฟล์เดิม)" : "อัปโหลดใบที่เซ็นแล้ว"}
          description="อัปโหลดใบขอเบิกที่ลงลายมือชื่อแล้ว สถานะเอกสารจะเป็น &quot;เอกสารครบถ้วน&quot; และฝ่าย IT นำไปขอเบิกกับบริษัทได้"
          subject={subjectOf(uploading)}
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
              {file && ` · เลือกแล้ว: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`}
            </span>
          </label>
        </ConfirmDialog>
      )}

      {cancelling && (
        <ConfirmDialog
          tone="danger"
          title="ยกเลิกใบขอเบิกนี้?"
          description="ใบขอเบิกจะถูกยกเลิกและส่งต่อให้ IT ไม่ได้อีก แต่ยังเก็บไว้ในรายการเป็นประวัติ ยกเลิกแล้วเปลี่ยนกลับไม่ได้"
          subject={subjectOf(cancelling)}
          error={error}
          confirmLabel="ยกเลิกใบขอเบิก"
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
