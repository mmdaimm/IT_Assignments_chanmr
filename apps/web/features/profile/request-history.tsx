"use client";

import { useState } from "react";
import Link from "next/link";
import { transferToText, upgradeDeviceText, type DeviceRequest } from "@/lib/api";
import { REQUEST_STATUS_LABEL, REQUEST_STATUS_STYLE, approvalDisplay, isRepair } from "@/lib/constants";
import { DetailEmpty } from "@/components/ui/detail-dialog";
import { ChevronRightIcon } from "@/components/ui/icons";
import { TypeBadge } from "@/features/requests/request-table-ui";
import { formatDate } from "@/features/requests/format";

/** แสดงก่อนกี่ใบ (ที่เหลือกดดูทั้งหมด) */
const PREVIEW = 5;

/** รายละเอียดสั้น ๆ ของใบ: เครื่องที่อ้างถึง ผู้รับโอน หรืออาการที่แจ้งซ่อม */
const summary = (r: DeviceRequest) => {
  if (r.request_type === "TRANSFER") return `${r.quantity ?? 0} เครื่อง · โอนให้ ${transferToText(r)}`;
  if (isRepair(r)) return r.details ? `อาการ: ${r.details}` : null;
  if (r.upgrade_device) return upgradeDeviceText(r.upgrade_device);
  const qty = r.quantity && r.quantity > 1 ? `${r.quantity} เครื่อง` : null;
  const due = r.return_due ? `กำหนดคืน ${formatDate(r.return_due)}` : null;
  return [qty, due].filter(Boolean).join(" · ") || null;
};

/** คำอธิบายใต้แท็บใบขอ */
export const requestHistoryNote = (requests: DeviceRequest[]) => {
  const pending = requests.filter((r) => r.status === "PENDING").length;
  return `${pending > 0 ? `รอดำเนินการ ${pending} ใบ · ` : ""}กดที่ใบเพื่อไปหน้าขออุปกรณ์ (พิมพ์ อัปโหลด หรือยกเลิกใบได้ที่นั่น)`;
};

/**
 * ประวัติใบขอทั้งหมดของตัวเองในหน้าโปรไฟล์ (ดูอย่างเดียว ใหม่สุดก่อน) เนื้อหาของแท็บ "ใบขอที่เคยทำ"
 * กดที่ใบเพื่อไปหน้าขออุปกรณ์ ซึ่งพิมพ์ อัปโหลด หรือยกเลิกใบได้
 */
export function RequestHistory({ requests }: { requests: DeviceRequest[] }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? requests : requests.slice(0, PREVIEW);

  return (
      <div className="space-y-2">
        {requests.length === 0 ? (
          <DetailEmpty>ยังไม่เคยส่งใบขอ</DetailEmpty>
        ) : (
          <>
            {shown.map((r) => {
              const approval = approvalDisplay(r);
              const status = approval ?? {
                label: REQUEST_STATUS_LABEL.CANCELLED,
                style: REQUEST_STATUS_STYLE.CANCELLED,
              };
              const cancelled = r.status === "CANCELLED";
              const detail = summary(r);
              return (
                <Link
                  key={r.id}
                  href="/request"
                  className="group flex items-center gap-4 rounded-xl border border-border px-4 py-3 transition-colors hover:border-primary/40 hover:bg-muted/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-mono text-[13px] font-semibold tracking-tight ${
                          cancelled ? "text-muted-foreground line-through" : "text-foreground"
                        }`}
                      >
                        {r.request_no}
                      </span>
                      <TypeBadge type={r.request_type} />
                      <span className="text-[13px] font-medium text-foreground">{r.device_type}</span>
                    </div>
                    {detail && (
                      <p className="mt-0.5 truncate text-xs text-muted-foreground" title={detail}>
                        {detail}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-medium ${status.style}`}
                    >
                      {status.label}
                    </span>
                    <p className="mt-1 whitespace-nowrap text-2xs text-muted-foreground">
                      {isRepair(r) ? "แจ้งเมื่อ" : "ขอเมื่อ"} {formatDate(r.created_at.slice(0, 10))}
                    </p>
                  </div>
                  <ChevronRightIcon
                    size={16}
                    className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
              );
            })}
            {requests.length > PREVIEW && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="w-full rounded-lg py-2 text-xs font-medium text-primary transition-colors hover:bg-primary/5"
              >
                {showAll ? "แสดงน้อยลง" : `ดูทั้งหมด (${requests.length} ใบ)`}
              </button>
            )}
          </>
        )}
      </div>
  );
}
