import type { ReactNode } from "react";
import {
  transferToText,
  upgradeDeviceText,
  type DeviceRequest,
  type RequestType,
} from "@/lib/api";
import {
  ACCESSORIES,
  RECEIPT_RESULTS,
  REQUEST_TYPE_LABEL,
} from "@/lib/constants";
import { formatDate } from "@/features/requests/format";
import {
  A4Page,
  CheckBox,
  COMPANY_TH,
} from "@/features/requests/documents/document-parts";

/** ตัวอักษรต่อบรรทัดโดยประมาณที่ขนาด 8px (ช่องรายละเอียดการรับมอบของใบหลายเครื่องมี 4 บรรทัด) */
const SMALL_CHARS_PER_LINE = 140;
/** แถวต่อหน้าของรายการแนบท้าย (A4 หนึ่งหน้า) */
const ROWS_PER_PAGE = 40;

/* ========================================================================== */
/* ใบคำขอคอมพิวเตอร์และอุปกรณ์ IT (แบบฟอร์ม v9) ขนาด A4 หน้าเดียว                      */
/* ผู้ขอพิมพ์ไปเซ็น ให้ผู้อนุมัติ/ผู้จัดการแผนกลงนาม แล้วอัปโหลดกลับเข้าระบบ               */
/* ส่วน "การรับมอบอุปกรณ์จากแผนก IT": รายละเอียดอุปกรณ์มาจากตอน IT ออกใบเบิก            */
/*   วันที่ส่งมอบ/วันที่ใต้ลายเซ็นส่งมอบ-รับมอบ ใส่ให้ตอน IT กดพิมพ์ (handoverDate)          */
/* ข้อความยาวเกินช่องถูกตัด (ฟอร์มจำกัดความยาวไว้แล้ว ดู REQUEST_TEXT_MAX)              */
/* ใบยืม/ใบคืนใช้แบบฟอร์มเดียวกัน: ใบคืน = เครื่องที่นำมาคืน + ผลการรับมอบที่ IT ตรวจ          */
/* ใบที่ขอหลายเครื่อง (ออกใบแล้ว): ไม่มีช่อง Asset Code/Serial ทุกเครื่องอยู่ในรายละเอียดการรับมอบ */
/* ใบโอนย้าย: ผู้รับโอนแทนช่องโปรแกรม · ส่วนรับมอบ = ผู้โอนส่งมอบให้ผู้รับ เซ็น 3 ฝ่าย (ผู้โอน ผู้รับ IT)  */
/* เครื่องเยอะจนเกินช่อง: ช่องรายละเอียดเขียนจำนวนรวม แล้วพิมพ์ "รายการอุปกรณ์แนบท้าย" เพิ่มหน้า    */
/* ========================================================================== */

/** ช่องประเภทคำขอบนใบ (อัพเกรดเป็นประเภทของระบบนี้ เพิ่มจากแบบฟอร์มต้นฉบับ) */
const TYPE_BOXES: RequestType[] = [
  "WITHDRAW",
  "UPGRADE",
  "BORROW",
  "RETURN",
  "TRANSFER",
];

const TERMS = [
  "ใช้อุปกรณ์เพื่อการทำงานอย่างเหมาะสม และรับผิดชอบความเสียหายหรือสูญหายจากการใช้งานผิดวิธีหรือความประมาท ตามระเบียบบริษัท",
  "ดูแลตัวเครื่องและอุปกรณ์เสริม เช่น Adapter, Mouse, Keyboard, กระเป๋า และสายเชื่อมต่อให้ครบถ้วน พร้อมแจ้ง IT ทันทีเมื่อชำรุดหรือสูญหาย",
  "ห้ามแกะ ดัดแปลง เปลี่ยนชิ้นส่วน เคลื่อนย้าย ส่งต่อ หรือให้บุคคลอื่นใช้อุปกรณ์โดยไม่ได้รับอนุญาตจากแผนก IT",
  "ห้ามติดตั้ง ลบ หรือแก้ไข Software, ระบบปฏิบัติการ, Antivirus และการตั้งค่าความปลอดภัยด้วยตนเอง ให้ใช้เฉพาะโปรแกรมที่บริษัทอนุญาต",
  "ต้องคืนตัวเครื่องและอุปกรณ์เสริมทั้งหมดเมื่อสิ้นสุดการใช้งาน เปลี่ยนหน้าที่ สิ้นสุดโครงการ ลาออก หรือเมื่อบริษัทเรียกคืน",
  "กรณีอยู่ในความรับผิดชอบของผู้ควบคุมงาน ผู้รับเหมา หรือโครงการ ผู้รับผิดชอบต้องติดตามและส่งคืนให้ครบถ้วน มิฉะนั้นให้ดำเนินการตามระเบียบบริษัท",
];

const BLANK_DATE = "วันที่ ____ / ____ / ______";

/**
 * รายละเอียดการรับมอบ (ข้อความเดียวเรียงต่อกัน)
 * - อัพเกรด: รายละเอียดการรับมอบที่ IT กรอกเอง
 * - คืน: ชื่อเครื่องที่คืน + รายละเอียด/สภาพเครื่องที่ IT กรอก
 * - คอมประกอบ (ไม่มียี่ห้อ/รุ่น): สเปคอย่างเดียว (CPU, VGA, RAM, HDD)
 * - อุปกรณ์ทั่วไป: ชื่อ + สเปค (ไม่ใส่ยี่ห้อ/รุ่นซ้ำ ชื่ออุปกรณ์มียี่ห้อ/รุ่นอยู่แล้ว)
 */
const handoverDetail = (r: DeviceRequest) => {
  const flat = (v: string | null) => (v ?? "").replace(/\s*\r?\n\s*/g, ", ");
  if (r.request_type === "UPGRADE") return flat(r.receipt_upgrade_items);
  if (r.request_type === "RETURN")
    return [r.receipt_device_name, flat(r.receipt_upgrade_items)]
      .filter((v) => v?.trim())
      .join(", ");
  const assembled = !r.receipt_brand?.trim() && !r.receipt_model?.trim();
  const parts = assembled
    ? [r.receipt_spec]
    : [r.receipt_device_name, r.receipt_spec];
  return parts.filter((v) => v?.trim()).join(", ");
};

/** เครื่องทั้งหมดในใบที่ขอหลายเครื่อง (เครื่องแรกจากช่อง receipt_* + เครื่องเพิ่ม) · ใบโอนย้าย = เครื่องที่โอน */
const handoverDevices = (r: DeviceRequest) => {
  const items = (list: DeviceRequest["receipt_items"]) =>
    [...(list ?? [])]
      .sort((a, b) => a.item_no - b.item_no)
      .map((i) => ({ no: i.item_no, name: i.device_name, serial: i.serial, spec: i.spec }));
  if (r.request_type === "TRANSFER") return items(r.transfer_items);
  return [
    { no: 1, name: r.receipt_device_name, serial: r.receipt_serial, spec: r.receipt_spec },
    ...items(r.receipt_items),
  ];
};

/** ไม่เกินกี่เครื่องที่ยังใส่สเปคย่อต่อท้ายชื่อ (เกินนี้ใส่แค่ชื่อ + S/N ให้พอดีช่อง) */
const SPEC_UP_TO = 3;

/**
 * รายละเอียดการรับมอบของใบที่ขอหลายเครื่อง: เครื่องคั่นด้วย ", " (ไม่ใส่ Asset Code)
 * ไม่เกิน 3 เครื่อง = ชื่อ S/N (สเปคย่อ) · เกิน = ชื่อ S/N
 */
const multiHandoverDetail = (r: DeviceRequest) => {
  const devices = handoverDevices(r);
  const withSpec = devices.length <= SPEC_UP_TO;
  return devices
    .map((d) =>
      [
        d.name?.trim(),
        d.serial?.trim() && `S/N ${d.serial.trim()}`,
        // สเปคคั่นด้วย / ไม่ให้ปนกับ ", " ที่ใช้คั่นเครื่อง
        withSpec && d.spec?.trim() && `(${d.spec.trim().replace(/\s*,\s*/g, " / ")})`,
      ]
        .filter(Boolean)
        .join(" "),
    )
    .filter(Boolean)
    .join(", ");
};

/** ใบโอนย้าย: เครื่องที่โอน + หมายเหตุ/สภาพเครื่องที่ IT กรอกตอนออกใบ */
const transferHandoverDetail = (r: DeviceRequest) => {
  const note = (r.receipt_upgrade_items ?? "").replace(/\s*\r?\n\s*/g, ", ").trim();
  return [multiHandoverDetail(r), note && `หมายเหตุ: ${note}`].filter(Boolean).join(" · ");
};

/** ตัวอักษรต่อบรรทัดโดยประมาณที่ขนาด 10px (เกินความจุของช่อง = ย่อตัวอักษรให้พอดีขึ้น) */
const CHARS_PER_LINE = 115;

/** ข้อความต่อเนื่องบนเส้นประ (ค่าเริ่มต้น 2 บรรทัด ยาวเกินถูกตัด) */
function FlowLines({ text, lines = 2 }: { text?: string | null; lines?: number }) {
  const height = lines * 15;
  // ข้อความยาวกว่าช่อง (เช่น ใบที่ขอหลายเครื่องชื่อยาว) ย่อเหลือ 8px ให้ใส่ได้มากขึ้นก่อนถูกตัด
  const small = (text?.length ?? 0) > lines * CHARS_PER_LINE;
  return (
    <div className="relative" style={{ height }}>
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          className="absolute inset-x-0 border-b border-dashed border-slate-500"
          style={{ top: i * 15 + 14 }}
        />
      ))}
      <p
        className={`relative overflow-hidden break-words px-0.5 leading-[15px] ${small ? "text-[8px]" : "text-[10px]"}`}
        style={{ height }}
      >
        {text || ""}
      </p>
    </div>
  );
}

/** "2026-12-18" → "วันที่ 18 / 12 / 2026" (ไม่มีวันที่ = เว้นช่องให้เขียนเอง) */
const dateText = (ymd?: string | null) => {
  if (!ymd) return BLANK_DATE;
  const [y, m, d] = ymd.split("-");
  return `วันที่ ${d} / ${m} / ${y}`;
};

/** หัวข้อของแต่ละส่วน */
function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mt-2 mb-0.5 text-[12px] font-bold">{children}</h2>;
}

/** ป้ายชื่อ + ค่าบนเส้นประ (ข้อมูลผู้ขอ) */
function LineField({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex h-[21px] min-w-0 items-end gap-3">
      <span className="w-[86px] shrink-0 pb-0.5 font-bold">{label}</span>
      <span className="h-[20px] min-w-0 flex-1 truncate border-b border-dashed border-slate-500 px-1 leading-[20px]">
        {value || ""}
      </span>
    </div>
  );
}

/** กล่องขอบมนมีป้ายชื่อด้านบน */
function Box({
  label,
  children,
  className = "",
}: {
  label: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`min-w-0 rounded-md border border-slate-400 px-2 py-1 ${className}`}
    >
      <p className="text-[9.5px] font-bold">{label}</p>
      <div className="min-w-0 text-[11px] leading-[15px]">{children}</div>
    </div>
  );
}

/** ค่าในกล่อง: ข้อความยาวเกินจำนวนบรรทัดถูกตัด */
function BoxText({
  text,
  lines = 1,
}: {
  text?: string | number | null;
  lines?: number;
}) {
  return (
    <p
      className="overflow-hidden break-words whitespace-pre-line"
      style={{ height: lines * 15 }}
    >
      {text ?? ""}
    </p>
  );
}

/** เส้นประให้กรอกด้วยมือ (มีค่า = พิมพ์ค่าบนเส้น เกินช่องตัดท้าย) */
function BlankLine({ value }: { value?: string | null }) {
  return (
    <div className="h-[15px] truncate border-b border-dashed border-slate-500 px-0.5 text-[10px] leading-[14px]">
      {value || ""}
    </div>
  );
}

/** ช่องลงนาม: หัวข้อ, ตัวเลือก, เส้นเซ็น, ป้ายใต้เส้น, วันที่ */
function SignBox({
  title,
  top,
  caption,
}: {
  title: string;
  top: ReactNode;
  caption: string;
}) {
  return (
    <div className="flex flex-col rounded-md border border-slate-500 text-[10px]">
      <p className="border-b border-slate-300 py-1 text-center text-[10.5px] font-bold">
        {title}
      </p>
      <div className="flex flex-1 flex-col px-2.5 pt-1 pb-1">
        <div className="min-h-[18px]">{top}</div>
        <div className="mt-5 border-b border-slate-700" />
        <p className="mt-1 text-center">{caption}</p>
        <p className="text-center">{BLANK_DATE}</p>
      </div>
    </div>
  );
}

function ApproveChoices() {
  return (
    <div className="flex gap-4">
      <CheckBox label="อนุมัติ" />
      <CheckBox label="ไม่อนุมัติ" />
    </div>
  );
}

export function RequestDocument({
  request: r,
  handoverDate,
  receiverDate,
}: {
  request: DeviceRequest;
  /** วันที่ส่งมอบ YYYY-MM-DD (ใส่ให้ตอน IT พิมพ์) ไม่มี = เว้นว่าง */
  handoverDate?: string | null;
  /** วันที่ใต้ลายเซ็นผู้รับมอบ (ใบคืน: ใส่ให้ตอนผู้ขอพิมพ์) ไม่มี = เว้นว่าง */
  receiverDate?: string | null;
}) {
  // รายละเอียดอุปกรณ์จากตอน IT ออกใบเบิก (ยังไม่ออก = เว้นว่าง)
  const issued = !!r.issued_at;
  // ใบโอนย้าย: ผู้โอน (ผู้ขอ) ส่งมอบให้ผู้รับโดยตรง เครื่องรู้ตั้งแต่ตอนส่งใบ
  const transfer = r.request_type === "TRANSFER";
  // ขอหลายเครื่องและ IT ออกใบแล้ว / ใบโอนย้าย: เครื่องทั้งหมดอยู่ในรายละเอียดการรับมอบ
  const multi = transfer || (issued && (r.receipt_items?.length ?? 0) > 0);
  // ข้อความรายการเครื่อง (หลายเครื่อง) ยาวเกิน 4 บรรทัดที่ 8px = ย้ายรายการไปหน้าแนบท้าย
  const multiText = transfer ? transferHandoverDetail(r) : multi ? multiHandoverDetail(r) : "";
  const attachDevices =
    multiText.length > 4 * SMALL_CHARS_PER_LINE ? handoverDevices(r) : [];
  const attachPages = Array.from(
    { length: Math.ceil(attachDevices.length / ROWS_PER_PAGE) },
    (_, i) => attachDevices.slice(i * ROWS_PER_PAGE, (i + 1) * ROWS_PER_PAGE),
  );
  const transferNote = (r.receipt_upgrade_items ?? "").replace(/\s*\r?\n\s*/g, ", ").trim();
  const attachSummary = [
    `รวม ${attachDevices.length} เครื่อง รายละเอียดตามรายการอุปกรณ์แนบท้าย (${attachPages.length} หน้า)`,
    transfer && transferNote && `หมายเหตุ: ${transferNote}`,
  ]
    .filter(Boolean)
    .join(" · ");
  const main = (
    <A4Page cancelled={r.status === "CANCELLED"}>
      <div className="flex h-full flex-col text-[11px] leading-snug">
        {/* หัวเอกสาร */}
        <header className="flex items-start gap-5">
          <div className="flex h-[52px] w-[118px] shrink-0 items-center justify-center rounded-xl border-2 border-blue-700 text-[20px] font-bold text-blue-700">
            IT
          </div>
          <div className="flex-1 pt-1">
            <p className="text-[15px] font-bold">{COMPANY_TH}</p>
            <p className="text-[10px]">CHAN MR GROUP CO.,LTD.</p>
            <p className="text-[10px]">
              ต.คลองพระอุดม อ.ลาดหลุมแก้ว จ.ปทุมธานี 12140
            </p>
          </div>
          <div className="w-[190px] shrink-0 rounded-md bg-slate-100 px-3 py-1.5 text-[10px] leading-[14px]">
            <p className="font-bold">เลขที่เอกสาร</p>
            <p>{r.request_no}</p>
            <p className="font-bold">วันที่</p>
            <p>{formatDate(r.created_at)}</p>
          </div>
        </header>

        <div className="mt-1.5 text-center">
          <h1 className="text-[17px] font-bold">ใบคำขอคอมพิวเตอร์และอุปกรณ์ IT</h1>
          <p className="text-[8.5px] font-bold tracking-[0.15em] text-slate-500">
            COMPUTER AND IT EQUIPMENT REQUEST FORM
          </p>
        </div>

        <p className="mt-1.5 font-bold">
          เรียน ผู้บังคับบัญชาและแผนกเทคโนโลยีสารสนเทศ
        </p>
        <div className="mt-1 border-l-4 border-blue-700 bg-slate-50 px-3 py-1 text-[10px]">
          <p className="font-bold text-blue-700">
            เรื่อง ขออนุมัติคอมพิวเตอร์และอุปกรณ์ IT
          </p>
          <p>
            ข้าพเจ้ามีความประสงค์ขอรับการพิจารณาอุปกรณ์ตามรายละเอียดด้านล่าง
            เพื่อใช้ในการปฏิบัติงานของบริษัท
          </p>
        </div>

        {/* ข้อมูลผู้ขอ */}
        <SectionTitle>ข้อมูลผู้ขอ</SectionTitle>
        <div className="grid grid-cols-2 gap-x-8 gap-y-0.5">
          <LineField label="ชื่อ-นามสกุล" value={r.requester_name} />
          <LineField label="รหัสพนักงาน" value={r.employee_code} />
          <LineField label="แผนก" value={r.department} />
          <LineField label="ตำแหน่ง" value={r.position} />
          <LineField label="ไซต์/สาขา" value={r.location} />
          <LineField label="เบอร์ติดต่อ" value={r.phone} />
        </div>
        <div className="mt-1.5 flex items-center gap-5">
          <span className="w-[86px] shrink-0 font-bold">ประเภทคำขอ</span>
          {TYPE_BOXES.map((t) => (
            <CheckBox
              key={t}
              checked={r.request_type === t}
              label={<b>{REQUEST_TYPE_LABEL[t]}</b>}
            />
          ))}
        </div>

        {/* รายละเอียดคำขอ */}
        <SectionTitle>รายละเอียดคำขอ</SectionTitle>
        <div className="grid grid-cols-4 gap-1.5">
          <Box label="ประเภทคำขอ">
            <BoxText text={`ขอ${REQUEST_TYPE_LABEL[r.request_type]}`} />
          </Box>
          <Box label="จำนวน">
            <BoxText text={r.quantity} />
          </Box>
          <Box label="วันที่ต้องการใช้งาน">
            <BoxText text={r.needed_date && formatDate(r.needed_date)} />
          </Box>
          <Box label="กำหนดคืน">
            <BoxText text={r.return_due && formatDate(r.return_due)} />
          </Box>
        </div>
        <Box label={transfer ? "ประเภทอุปกรณ์ / จำนวนที่โอน" : "ประเภทอุปกรณ์ / รายละเอียด"} className="mt-1.5">
          {/* ขออัพเกรด: ประเภท + เครื่องที่ขออัพเกรด */}
          <BoxText
            text={
              transfer
                ? `${r.device_type} · ${r.quantity ?? 0} เครื่อง (รายการเครื่องอยู่ในส่วนการส่งมอบด้านล่าง)`
                : r.upgrade_device
                ? [r.device_type, upgradeDeviceText(r.upgrade_device)]
                    .filter(Boolean)
                    .join(" · ")
                : r.device_type
            }
          />
        </Box>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          <Box label="รายละเอียด / เหตุผล">
            <BoxText text={r.details} lines={3} />
          </Box>
          {transfer ? (
            <Box label="ผู้รับโอน">
              <BoxText
                text={[
                  transferToText(r),
                  r.transfer_to_department && `แผนก ${r.transfer_to_department}`,
                ]
                  .filter(Boolean)
                  .join("\n")}
                lines={3}
              />
            </Box>
          ) : (
            <Box label="โปรแกรมที่ต้องใช้ / ข้อกำหนดเพิ่มเติม">
              <BoxText text={r.programs} lines={3} />
            </Box>
          )}
        </div>
        <p className="mt-1.5 rounded-md border border-dashed border-slate-400 px-2 py-0.5 text-[9px] text-slate-600">
          กรณีอุปกรณ์ที่มี Serial Number กรุณาระบุ S/N ให้ครบถ้วน
          เอกสารฉบับนี้ใช้เป็นหลักฐานประกอบการพิจารณาและดำเนินการของแผนก IT
        </p>

        {/* การลงนาม */}
        <SectionTitle>การลงนามและผลดำเนินการ</SectionTitle>
        <div className="grid grid-cols-3 gap-3">
          <SignBox
            title="ผู้ยื่นคำขอ"
            top="รับรองข้อมูลในคำขอนี้"
            caption="ลายเซ็น / ชื่อผู้ขอ"
          />
          <SignBox
            title="ผู้อนุมัติ"
            top={<ApproveChoices />}
            caption="ลายเซ็น / ชื่อผู้อนุมัติ"
          />
          <SignBox
            title="ผู้จัดการแผนก"
            top={<ApproveChoices />}
            caption="ลายเซ็น / ชื่อผู้จัดการ"
          />
        </div>

        {/* ข้อตกลง */}
        <SectionTitle>ข้อตกลงและเงื่อนไขการใช้งานอุปกรณ์ IT</SectionTitle>
        <div className="rounded-md border border-dashed border-slate-400 px-2.5 py-1.5 text-[8.5px] leading-[12px]">
          <p className="mb-1 font-bold">
            ผู้รับมอบตกลงใช้งานและดูแลอุปกรณ์ของบริษัทตามเงื่อนไขต่อไปนี้
          </p>
          <ol className="grid grid-cols-2 gap-x-6 gap-y-1">
            {TERMS.map((t, i) => (
              <li key={i} className="flex gap-1.5">
                <span className="w-3 shrink-0 font-bold">{i + 1}.</span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
          <div className="mt-1.5 border-t border-dashed border-slate-400 pt-1.5">
            <CheckBox
              label={<b>ผู้รับมอบได้ตรวจสอบอุปกรณ์ อ่าน และยอมรับข้อตกลงข้างต้นแล้ว</b>}
            />
          </div>
        </div>

        {/* การรับมอบ (กรอกด้วยมือตอนส่งมอบ) */}
        <SectionTitle>{transfer ? "การส่งมอบอุปกรณ์ (โอนย้าย)" : "การรับมอบอุปกรณ์จากแผนก IT"}</SectionTitle>
        <div className="space-y-1 rounded-md border border-slate-500 p-1.5 text-[9.5px]">
          <div className="grid grid-cols-4 gap-1.5">
            <Box label="วันที่ส่งมอบ">
              <BlankLine value={handoverDate && formatDate(handoverDate)} />
            </Box>
            <Box label={transfer ? "เจ้าหน้าที่ IT ผู้ตรวจ" : "เจ้าหน้าที่ IT ผู้ส่งมอบ"}>
              <BlankLine value={issued ? r.issued_by_name : null} />
            </Box>
            <Box label="ผู้รับมอบ">
              <BlankLine value={transfer ? r.transfer_to_name : issued ? r.requester_name : null} />
            </Box>
            <Box label="ผลการรับมอบ">
              {/* ใบคืน: IT เลือกตอนออกใบ · ใบอื่นเว้นให้ติ๊กเอง */}
              <p className="pt-0.5 text-[8.5px]">
                {RECEIPT_RESULTS.map(
                  ({ value, label }) =>
                    `[${issued && r.receipt_result === value ? "✓" : " "}] ${label}`,
                ).join(" ")}
              </p>
            </Box>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {!multi && (
              <>
                <Box label="Asset Code">
                  <BlankLine value={issued ? r.receipt_code : null} />
                </Box>
                <Box label="Serial Number">
                  <BlankLine value={issued ? r.receipt_serial : null} />
                </Box>
              </>
            )}
            <Box label="อุปกรณ์เสริม" className={multi ? "col-span-4" : "col-span-2"}>
              <div className="flex gap-4 pt-0.5 text-[9px]">
                {ACCESSORIES.map(({ value, label }) => (
                  <CheckBox
                    key={value}
                    checked={issued && r.receipt_accessories?.includes(value)}
                    label={label}
                  />
                ))}
              </div>
            </Box>
          </div>
          {/* หลายเครื่อง: ทุกเครื่องเรียงต่อกันคั่นด้วย ", " ใช้พื้นที่ช่อง Asset Code/Serial ที่ซ่อนไว้เป็นบรรทัดเพิ่ม */}
          <Box label="รายละเอียดการรับมอบอุปกรณ์">
            <FlowLines
              text={
                attachPages.length > 0
                  ? attachSummary
                  : transfer
                  ? transferHandoverDetail(r)
                  : issued
                    ? multi
                      ? multiHandoverDetail(r)
                      : handoverDetail(r)
                    : null
              }
              lines={multi ? 4 : 2}
            />
          </Box>
          <div className={`grid gap-2 ${transfer ? "grid-cols-3" : "grid-cols-2"}`}>
            {/* วันที่ตอนพิมพ์: IT พิมพ์ = ช่อง IT ผู้ส่งมอบ/ผู้ตรวจ · ผู้ขอพิมพ์ใบคืน = ช่องผู้รับมอบ ที่เหลือเขียนเอง */}
            {(transfer
              ? [
                  { title: "ผู้ส่งมอบ (ผู้โอน)", date: null },
                  { title: "ผู้รับมอบ (ผู้รับโอน)", date: null },
                  { title: "เจ้าหน้าที่ IT ผู้ตรวจ", date: handoverDate },
                ]
              : [
                  { title: "ผู้ส่งมอบจากแผนก IT", date: handoverDate },
                  { title: "ผู้รับมอบอุปกรณ์", date: receiverDate ?? null },
                ]
            ).map(({ title, date }) => (
              <div
                key={title}
                className="rounded-md border border-slate-400 px-3 py-1 text-center"
              >
                <p className="font-bold">{title}</p>
                <div className="mt-5 border-b border-slate-700" />
                <p className="mt-0.5">ลายเซ็น / {dateText(date)}</p>
              </div>
            ))}
          </div>
        </div>

        <footer className="mt-auto flex justify-between border-t border-slate-300 pt-1 text-[8px] text-slate-500">
          <span>เอกสารควบคุมภายใน - แผนกเทคโนโลยีสารสนเทศ</span>
          <span>
            เลขที่ {r.request_no} | ฉบับระบบ{attachPages.length > 0 && ` | หน้า 1/${attachPages.length + 1}`}
          </span>
        </footer>
      </div>
    </A4Page>
  );
  if (attachPages.length === 0) return main;
  const total = attachPages.length + 1;
  return (
    <div className="doc-pages space-y-4 print:space-y-0">
      {/* พิมพ์หลายหน้า: ให้หน้ากระดาษสูงพอดีจำนวนหน้า (globals.css ตั้งไว้หน้าเดียว) */}
      <style>{`@media print { html, body { height: ${total * 297}mm !important; } }`}</style>
      {main}
      {attachPages.map((rows, i) => (
        <AttachmentPage
          key={i}
          request={r}
          rows={rows}
          page={i + 2}
          total={total}
          count={attachDevices.length}
        />
      ))}
    </div>
  );
}

/** หน้ารายการอุปกรณ์แนบท้าย (ใบที่มีเครื่องเยอะเกินช่องในหน้าแรก) ลงชื่อกำกับทุกหน้า */
function AttachmentPage({
  request: r,
  rows,
  page,
  total,
  count,
}: {
  request: DeviceRequest;
  rows: ReturnType<typeof handoverDevices>;
  page: number;
  total: number;
  count: number;
}) {
  const cell = "border border-slate-400 px-1.5 truncate";
  return (
    <A4Page cancelled={r.status === "CANCELLED"}>
      <div className="flex h-full flex-col text-[11px] leading-snug">
        <header className="flex items-end justify-between gap-4 border-b-2 border-blue-700 pb-1.5">
          <div className="min-w-0">
            <p className="text-[14px] font-bold">
              รายการอุปกรณ์แนบท้าย{r.request_type === "TRANSFER" ? "ใบโอนย้าย" : "ใบคำขอ"}
            </p>
            <p className="truncate text-[10px] text-slate-600">
              {COMPANY_TH} · ผู้ขอ {r.requester_name}
              {r.request_type === "TRANSFER" && r.transfer_to_name && ` · ผู้รับโอน ${transferToText(r)}`}
            </p>
          </div>
          <div className="shrink-0 text-right text-[10px] leading-[14px]">
            <p>
              <b>เลขที่เอกสาร</b> {r.request_no}
            </p>
            <p>รวม {count} เครื่อง</p>
          </div>
        </header>
        <table className="mt-2 w-full table-fixed border-collapse text-[10px]">
          <thead>
            <tr className="h-[22px] bg-slate-100">
              <th className="w-10 border border-slate-400">ลำดับ</th>
              <th className="border border-slate-400">ชื่ออุปกรณ์</th>
              <th className="w-[140px] border border-slate-400">S/N</th>
              <th className="w-[210px] border border-slate-400">รายละเอียด</th>
              <th className="w-12 border border-slate-400">ตรวจรับ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.no} className="h-[22px]">
                <td className="border border-slate-400 text-center tabular-nums">{d.no}</td>
                <td className={cell}>{d.name}</td>
                <td className={cell}>{d.serial}</td>
                <td className={cell}>{d.spec}</td>
                <td className="border border-slate-400 text-center">☐</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-auto grid grid-cols-2 gap-8 pt-3 text-[10px]">
          {["ผู้ส่งมอบ ลงชื่อกำกับ", "ผู้รับมอบ ลงชื่อกำกับ"].map((t) => (
            <p key={t} className="flex items-end gap-2">
              <span className="shrink-0">{t}</span>
              <span className="h-4 flex-1 border-b border-dashed border-slate-500" />
            </p>
          ))}
        </div>
        <footer className="mt-2 flex justify-between border-t border-slate-300 pt-1 text-[8px] text-slate-500">
          <span>เอกสารควบคุมภายใน - แผนกเทคโนโลยีสารสนเทศ</span>
          <span>
            เลขที่ {r.request_no} | ฉบับระบบ | หน้า {page}/{total}
          </span>
        </footer>
      </div>
    </A4Page>
  );
}
