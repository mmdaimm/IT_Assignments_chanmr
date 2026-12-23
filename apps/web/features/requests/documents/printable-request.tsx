"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import type { DeviceRequest } from "@/lib/api";
import { RequestDocument } from "@/features/requests/documents/request-document";

/** วันนี้ตามเวลาเครื่อง YYYY-MM-DD */
const todayYmd = () => new Date().toLocaleDateString("en-CA");

/**
 * ใบเบิกที่ใส่วันที่ส่งมอบให้ตอนพิมพ์ (ใช้ตอนฝ่าย IT พิมพ์ใบไปเซ็นส่งมอบ)
 * ใส่วันที่ส่งมอบ และวันที่ใต้ลายเซ็นผู้ส่งมอบ เป็นวันที่กดพิมพ์ทุกครั้ง (ผู้รับมอบเขียนวันที่เอง)
 * ไม่ได้บันทึกลงระบบ · ใช้ได้ทั้งปุ่มพิมพ์และ Ctrl+P (event beforeprint)
 * fillOnPrint = false: แสดงใบตามปกติ (ผู้ขอพิมพ์ = วันที่เว้นว่าง)
 * fillReceiverOnPrint = ผู้ขอพิมพ์ใบคืนที่ IT ออกแล้ว: ใส่วันที่พิมพ์ใต้ลายเซ็นผู้รับมอบ (ช่องที่ผู้ขอเซ็น)
 */
export function PrintableRequest({
  request,
  fillOnPrint,
  fillReceiverOnPrint = false,
}: {
  request: DeviceRequest;
  fillOnPrint: boolean;
  fillReceiverOnPrint?: boolean;
}) {
  const [printDate, setPrintDate] = useState<string | null>(null);

  useEffect(() => {
    if (!fillOnPrint && !fillReceiverOnPrint) return;
    // flushSync: ให้วันที่อยู่ในหน้าก่อน browser จับภาพไปพิมพ์
    const before = () => flushSync(() => setPrintDate(todayYmd()));
    const after = () => setPrintDate(null);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, [fillOnPrint, fillReceiverOnPrint]);

  return (
    <RequestDocument
      request={request}
      handoverDate={fillOnPrint ? printDate : null}
      receiverDate={fillReceiverOnPrint ? printDate : null}
    />
  );
}
