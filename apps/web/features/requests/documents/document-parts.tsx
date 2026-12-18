import type { ReactNode } from "react";

/* ========================================================================== */
/* ชิ้นส่วนของเอกสาร A4 (ใบเบิก / ใบรับ) ตามแบบฟอร์มจริงของบริษัท                    */
/* ใช้สีตายตัว (ไม่ตาม dark mode) เพราะเป็นกระดาษที่พิมพ์ออกไป                         */
/* ขนาดตายตัว A4 (210 x 297 มม.) ทุกช่องสูงคงที่ ข้อความยาวเกินช่องจะถูกตัด            */
/* ========================================================================== */

export const COMPANY_TH = "บริษัท ชาญเอ็มอาร์ กรุ๊ป จำกัด";

/** ข้อตกลงและเงื่อนไขในใบรับ (ข้อความตามแบบฟอร์มจริง) ข้อ 6 มีส่วนที่เน้นตัวหนาขีดเส้นใต้ */
export const TERMS: ReactNode[] = [
  "ผู้ใช้งานเครื่องจะต้องรับผิดชอบต่อความเสียหายทั้งหมดที่เกิดจากการใช้งานที่ไม่เหมาะสมของเครื่อง",
  "ผู้ใช้งานเครื่องจะต้องรับผิดชอบชดใช้ค่าเสียหายให้กับบริษัทเนื่องจากทำให้เกิดการสูญหายหรือเกิดความเสียหายของเครื่องและอุปกรณ์เสริม เว้นแต่ผู้ใช้งานที่ได้รับเครื่องจะสามารถพิสูจน์ได้ว่าผู้ใช้งานได้ปฏิบัติถูกต้องอย่างรอบคอบระมัดระวัง",
  "ระหว่างการใช้งานให้ผู้ใช้งานมีหน้าที่ต้องป้องกันดูแลรักษาเครื่องและอุปกรณ์เสริมให้อยู่ในสภาพเรียบร้อย",
  "ห้ามผู้ใช้งานโยกย้าย หรือส่งต่อเครื่องและอุปกรณ์เสริมให้ผู้อื่น หากเกิดความเสียหายหรือสูญหาย ติดตามเครื่องและอุปกรณ์เสริมคืนไม่ได้ ผู้ใช้งานจะต้องรับผิดชอบชดใช้ค่าเสียหายให้กับบริษัท",
  "ผู้ใช้งานต้องส่งคืนเครื่องและอุปกรณ์เสริมให้กับบริษัทฯ เมื่อสิ้นสุดการว่าจ้างกับบริษัท",
  <>
    ในกรณีที่เบิกให้ผู้ควบคุมงาน (คอนเซาท์) ทางโปรเจคหรือผู้ดูแลโครงการนั้นๆ
    จะต้องรับผิดชอบและติดตามนำเครื่องส่งคืนเมื่อเสร็จสิ้นโครงการ{" "}
    <strong className="underline">
      หากติดตามนำเครื่องหรืออุปกรณ์นำส่งคืนไม่ได้ ทางโปรเจคหรือผู้ดูแลโครงการนั้นๆ
      ยินยอมให้ทางบริษัทหักค่าใช้จ่ายทั้งหมด ตามที่รายการทรัพย์สินที่เบิกไป
      หรือรับผิดชอบค่าเสียหายอื่นๆที่เกิดขึ้นทั้งหมด(ถ้ามี)
    </strong>
  </>,
  "อนุญาตสิทธิให้ใช้ Software เฉพาะที่กำหนดใน ( Minimum Specification Computer) เท่านั้น",
  "ห้ามติดตั้งโปรแกรมหรือซอฟแวร์ที่ไม่ได้รับอนุญาตโดยเด็ดขาด , ผู้ใช้งานต้องรับผิดชอบและชดใช้ค่าเสียหายให้กับบริษัทฯ เนื่องจากบุคคลใดคนหนึ่งทำให้เกิดความเสียหายเป็นผลจากการละเมิดในข้อบัญญัตินี้",
];

/** กระดาษ A4 ขนาดตายตัว (จอแคบกว่า A4 เลื่อนดูด้านข้างได้ ไม่ย่อ/ขยายเอกสาร) */
export function A4Page({ cancelled, children }: { cancelled?: boolean; children: ReactNode }) {
  return (
    <div className="overflow-x-auto pb-2 print:overflow-visible print:pb-0">
      <article className="print-area relative mx-auto flex h-[297mm] w-[210mm] shrink-0 flex-col overflow-hidden bg-white px-[14mm] py-[11mm] text-[13px] text-slate-900 shadow-card print:shadow-none">
        {/* ตราประทับใบที่ยกเลิกแล้ว */}
        {cancelled && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
          >
            <span className="-rotate-[30deg] rounded-2xl border-[6px] border-rose-500/60 px-10 py-2 text-[72px] font-bold tracking-widest text-rose-500/60">
              ยกเลิก
            </span>
          </div>
        )}
        {children}
      </article>
    </div>
  );
}

/** หัวเอกสาร: โลโก้ ชื่อบริษัท และเลขที่/วันที่ด้านขวา */
export function DocHeader({
  noLabel,
  no,
  date,
}: {
  noLabel: string;
  no?: string | null;
  date?: string | null;
}) {
  return (
    <header className="flex items-start gap-4 border-b-2 border-slate-800 pb-2">
      {/* <img> ธรรมดา: พิมพ์ได้ทันทีไม่ต้องรอ next/image */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo/large-1604078873104.jpg" alt="CMR" className="h-[62px] w-auto shrink-0" />
      <div className="flex-1 pt-0.5 leading-snug">
        <p className="text-[14px] font-bold">CHAN MR GROUP CO.,LTD.</p>
        <p className="text-[13px] font-bold">{COMPANY_TH}</p>
        <p className="text-[11px]">ต.คลองพระอุดม อ.ลาดหลุมแก้ว จ.ปทุมธานี 12140</p>
      </div>
      <div className="w-[250px] shrink-0 space-y-1 pt-1 text-[12px]">
        <InlineField label={noLabel} value={no} />
        <InlineField label="วันที่ :" value={date} />
      </div>
    </header>
  );
}

/** ป้ายชื่อ + ค่าบนเส้นประในบรรทัดเดียว (ค่าเกินช่องตัดท้าย) */
export function InlineField({
  label,
  value,
  className = "",
}: {
  label: ReactNode;
  value?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex h-[26px] min-w-0 items-end gap-2 ${className}`}>
      <span className="shrink-0 font-semibold">{label}</span>
      <span className="h-[24px] min-w-0 flex-1 truncate border-b border-dotted border-slate-600 px-1 leading-[24px]">
        {value || ""}
      </span>
    </div>
  );
}

/** ข้อความบนเส้นประหลายบรรทัด สูงคงที่ ข้อความเกินจำนวนบรรทัดถูกตัด */
export function DottedLines({ text, lines = 3 }: { text?: string | null; lines?: number }) {
  return (
    <div className="relative" style={{ height: lines * 26 }}>
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          className="absolute inset-x-0 border-b border-dotted border-slate-600"
          style={{ top: (i + 1) * 26 - 1 }}
        />
      ))}
      <p
        className="absolute inset-x-0 top-0 overflow-hidden whitespace-pre-line break-words px-1 leading-[26px]"
        style={{ height: lines * 26 }}
      >
        {text}
      </p>
    </div>
  );
}

export function CheckBox({ checked, label }: { checked?: boolean; label: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="flex h-[15px] w-[15px] items-center justify-center border border-slate-700 text-[12px] leading-none font-bold">
        {checked ? "✓" : ""}
      </span>
      <span>{label}</span>
    </span>
  );
}

/** ช่องเซ็นชื่อ: ลงชื่อ ____ / ( ชื่อ ) / ตำแหน่งหน้าที่ / วันที่ */
export function Signature({ role, name }: { role: ReactNode; name?: string | null }) {
  return (
    <div className="text-center text-[12px] leading-[26px]">
      <div className="flex items-end gap-1">
        <span className="shrink-0">ลงชื่อ</span>
        <span className="h-[24px] flex-1 border-b border-dotted border-slate-600" />
      </div>
      <div className="flex items-end gap-1">
        <span>(</span>
        <span className="h-[24px] min-w-0 flex-1 truncate border-b border-dotted border-slate-600 leading-[24px]">
          {name || ""}
        </span>
        <span>)</span>
      </div>
      <div className="font-semibold">{role}</div>
      <div className="flex items-end gap-1">
        <span className="shrink-0">วันที่</span>
        <span className="h-[24px] flex-1 border-b border-dotted border-slate-600" />
      </div>
    </div>
  );
}

/** ข้อตกลงและเงื่อนไข 8 ข้อ (ใบรับ) */
export function TermsList() {
  return (
    <section className="mt-2">
      <p className="font-bold">ข้อตกลงและเงื่อนไข :</p>
      <ol className="mt-0.5 space-y-[3px] text-[11.5px] leading-[17px]">
        {TERMS.map((t, i) => (
          <li key={i} className="flex gap-1.5">
            <span className="w-4 shrink-0 text-right">{i + 1}.</span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** บรรทัดยืนยันรับเครื่องก่อนช่องเซ็นชื่อของใบรับ */
export function AcceptLine() {
  return (
    <p className="mt-3 flex items-end gap-2 text-[12px]">
      <span className="h-[22px] w-[170px] shrink-0 border-b border-dotted border-slate-600" />
      <span>
        เข้าใจทุกข้อตกลงและเงื่อนไขและได้รับเครื่องในสภาพพร้อมใช้งาน
        <span className="ml-1 font-semibold">ลายเซ็นผู้ใช้งาน</span>
      </span>
    </p>
  );
}
