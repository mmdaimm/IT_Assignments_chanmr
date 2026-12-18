import type { DeviceRequest } from "@/lib/api";
import { formatDate } from "@/features/requests/format";
import {
  A4Page,
  AcceptLine,
  COMPANY_TH,
  DocHeader,
  DottedLines,
  InlineField,
  Signature,
  TermsList,
} from "@/features/requests/documents/document-parts";

/* ========================================================================== */
/* ใบรับ (พิมพ์ได้หลัง IT อนุมัติ) ขนาด A4 ตามแบบฟอร์มจริง                              */
/* - ขอเบิก  = "ใบรับคอมพิวเตอร์และอุปกรณ์" รายละเอียดเครื่องที่ IT กรอกตอนอนุมัติ         */
/* - ขออัพเกรด = "รับการอัพเกรดคอมพิวเตอร์และอุปกรณ์" รายการอัพเกรดที่ IT กรอกตอนอนุมัติ   */
/* ========================================================================== */

const OWNERSHIP = `อุปกรณ์ IT นี้, รายละเอียดได้อธิบายไว้ด้านล่าง เป็นของ${COMPANY_TH} บริษัทฯ ได้มอบหมายให้`;

function Purpose() {
  return (
    <p className="mt-2">
      <span className="font-semibold">วัตถุประสงค์ :</span> เพื่อใช้ในธุรกิจของบริษัท
    </p>
  );
}

export function ReceiptDocument({ request: r }: { request: DeviceRequest }) {
  const date = formatDate(r.reviewed_at?.slice(0, 10) ?? null);
  return r.request_type === "UPGRADE" ? (
    <UpgradeReceipt r={r} date={date} />
  ) : (
    <WithdrawReceipt r={r} date={date} />
  );
}

function WithdrawReceipt({ r, date }: { r: DeviceRequest; date: string }) {
  return (
    <A4Page>
      <DocHeader noLabel="เลขที่ใบเบิก :" no={r.request_no} date={date} />

      <h1 className="mt-4 text-center text-[19px] font-bold">ใบรับคอมพิวเตอร์และอุปกรณ์</h1>

      <p className="mt-3 pl-8">{OWNERSHIP}</p>

      <div className="mt-1 grid grid-cols-[1.35fr_1fr] gap-x-6">
        <InlineField label="ชื่อ - สกุล" value={r.requester_name} />
        <InlineField label="ตำแหน่ง" value={r.position} />
        <InlineField label="สังกัด" value={r.department} />
        <InlineField label="ประจำสถานที่" value={r.location} />
        <InlineField label="เบอร์ติดต่อ" value={r.phone} />
        <InlineField label="อีเมลล์ติดต่อ" value={r.email} />
      </div>

      <Purpose />

      <p className="mt-2 font-semibold">คำอธิบายชนิดของเครื่องมีดังนี้ :</p>
      <div className="grid grid-cols-2 gap-x-6 pl-4">
        <InlineField className="col-span-2" label="ชื่ออุปกรณ์ :" value={r.receipt_device_name} />
        <InlineField label="ยี่ห้อ :" value={r.receipt_brand} />
        <InlineField label="รุ่น :" value={r.receipt_model} />
        <InlineField label="S/N / S/T :" value={r.receipt_serial} />
        <InlineField label="CODE :" value={r.receipt_code} />
      </div>
      <div className="mt-0.5 flex gap-2 pl-4">
        <span className="shrink-0 pt-[1px] leading-[26px] font-semibold">สเปคเครื่อง :</span>
        <div className="min-w-0 flex-1">
          <DottedLines text={r.receipt_spec} lines={2} />
        </div>
      </div>

      <TermsList />
      <AcceptLine />

      {/* ช่องเซ็นชื่อ: 3 ช่องแถวบน ผู้จัดการโครงการแถวล่างด้านขวา (ตามแบบฟอร์ม) */}
      <div className="mt-auto grid grid-cols-3 gap-x-6 gap-y-2">
        <Signature role="ผู้จัดส่ง" />
        <Signature role="ผู้รับแทน" />
        <Signature role="ผู้ใช้งาน" name={r.requester_name} />
        <div className="col-start-3">
          <Signature role="ผู้จัดการโครงการ" />
        </div>
      </div>
    </A4Page>
  );
}

function UpgradeReceipt({ r, date }: { r: DeviceRequest; date: string }) {
  return (
    <A4Page>
      <DocHeader noLabel="เลขที่ใบเบิก :" no={r.request_no} date={date} />

      <h1 className="mt-4 text-center text-[19px] font-bold">รับการอัพเกรดคอมพิวเตอร์และอุปกรณ์</h1>

      <p className="mt-3 pl-8">{OWNERSHIP}</p>

      <div className="mt-1 grid grid-cols-[1.35fr_1fr] gap-x-6">
        <InlineField label="ชื่อ - สกุล" value={r.requester_name} />
        <InlineField label="ตำแหน่ง" value={r.position} />
        <InlineField label="สังกัด" value={r.department} />
        <InlineField label="ประจำสถานที่" value={r.location} />
      </div>

      <Purpose />

      <div className="mt-2">
        <p className="font-semibold">รายการอัพเกรด:</p>
        <DottedLines text={r.receipt_upgrade_items} lines={4} />
      </div>

      <TermsList />
      <AcceptLine />

      <div className="mt-auto grid grid-cols-4 gap-x-4">
        <Signature role="ผู้จัดส่ง" />
        <Signature role="ผู้รับแทน" />
        <Signature role="ผู้ใช้งาน" name={r.requester_name} />
        <Signature role="ผู้จัดการโครงการ" />
      </div>
    </A4Page>
  );
}
