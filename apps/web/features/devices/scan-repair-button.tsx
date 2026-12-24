"use client";

import { useState } from "react";
import Link from "next/link";
import { createRepairByDevice, type DeviceRequest } from "@/lib/api";
import { errorMessage } from "@/lib/utils";
import { ConfirmDialog, DialogSubject } from "@/components/ui/confirm-dialog";
import { inputClass } from "@/components/ui/form-fields";
import { SettingsIcon } from "@/components/ui/icons";

/**
 * ปุ่มแจ้งซ่อมในหน้าสแกน QR: กรอกอาการแล้วสร้างใบแจ้งซ่อมทันที (ขึ้นที่หน้าจัดการใบขอของ IT)
 * IT กดแจ้งเครื่องที่มีคนถือ = ใบในชื่อคนถือ (IT เปิดแทน)
 */
export function ScanRepairButton({
  deviceId,
  deviceLabel,
  role,
  holderName,
  siteName,
  className,
}: {
  deviceId: number;
  deviceLabel: string;
  role: "it" | "holder";
  /** IT: ชื่อคนถือเครื่อง (null = เครื่องว่าง) */
  holderName?: string | null;
  /** IT: เครื่องติดตั้งอยู่ที่ไซต์งาน (ชื่อไซต์ · จุดติดตั้ง) */
  siteName?: string | null;
  className: string;
}) {
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<DeviceRequest | null>(null);

  const handleSend = async () => {
    if (!details.trim()) return setError("กรุณาระบุอาการหรือปัญหาที่พบ");
    setBusy(true);
    setError(null);
    try {
      setCreated(await createRepairByDevice(deviceId, details.trim()));
      setOpen(false);
      setDetails("");
    } catch (err) {
      setError(errorMessage(err, "แจ้งซ่อมไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-emerald-500/30 bg-emerald-50 p-4 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300"
      >
        <p className="font-semibold">ส่งใบแจ้งซ่อม {created.request_no} แล้ว</p>
        <p className="mt-0.5 text-xs">
          {role === "it" ? "ใบอยู่ที่หน้าจัดการใบขออุปกรณ์ กดรับเรื่องได้เลย" : "รอฝ่าย IT รับเรื่อง ติดตามสถานะได้ที่หน้าขออุปกรณ์"}
        </p>
        <Link
          href={role === "it" ? "/handle-request" : "/request"}
          className="mt-2 inline-block text-xs font-semibold underline"
        >
          {role === "it" ? "ไปหน้าจัดการใบขออุปกรณ์" : "ดูใบขอของฉัน"}
        </Link>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setError(null);
        }}
        className={className}
      >
        แจ้งซ่อม / แจ้งปัญหา
      </button>
      {open && (
        <ConfirmDialog
          tone="info"
          icon={SettingsIcon}
          title="แจ้งซ่อมเครื่องนี้"
          subject={
            <DialogSubject
              title={deviceLabel}
              subtitle={
                role === "it"
                  ? holderName
                    ? `ใบจะอยู่ในชื่อผู้ถือเครื่อง: ${holderName} (IT เปิดแทน)`
                    : siteName
                      ? `เครื่องอยู่ที่ไซต์ ${siteName} ใบจะอยู่ในชื่อของคุณ ระบบเติมชื่อไซต์ท้ายอาการให้`
                      : "เครื่องว่าง ใบจะอยู่ในชื่อของคุณ"
                  : "ไม่ต้องพิมพ์หรือเซ็นใบ ส่งแล้วรอฝ่าย IT รับเรื่อง"
              }
            />
          }
          error={error}
          confirmLabel="ส่งใบแจ้งซ่อม"
          busyLabel="กำลังส่ง..."
          cancelLabel="ปิด"
          busy={busy}
          onConfirm={handleSend}
          onClose={() => !busy && setOpen(false)}
        >
          <label className="mt-4 block text-left">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">
              อาการ / ปัญหาที่พบ<span className="ml-0.5 text-rose-500">*</span>
            </span>
            <textarea
              rows={4}
              maxLength={200}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="เช่น เปิดไม่ติด, จอมีเส้น, แบตเตอรี่ชาร์จไม่เข้า (บอกว่าเริ่มเป็นเมื่อไร)"
              className={`${inputClass("sm")} h-auto py-2 leading-relaxed`}
            />
            <span className="mt-1 block text-right text-2xs text-muted-foreground">{details.trim().length}/200</span>
          </label>
        </ConfirmDialog>
      )}
    </>
  );
}
