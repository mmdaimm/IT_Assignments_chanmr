import type { ReactNode } from "react";
import type { DeviceRequest, RequestType } from "@/lib/api";
import { REQUEST_TYPE_LABEL } from "@/lib/constants";
import { formatDate } from "../format";

/* ========================================================================== */
/* ใบคำขอเบิกคอมพิวเตอร์และอุปกรณ์ IT ขนาด A4 (ตามไฟล์ตัวอย่างเอกสาร)              */
/* ใช้สีตายตัว (ไม่ตาม dark mode) เพราะเป็นกระดาษที่พิมพ์ออกไป                      */
/* ขนาดตายตัว A4 (210 x 297 มม.) และทุกช่องสูงคงที่ ข้อความยาวเกินช่องจะถูกตัด       */
/* (ฟอร์มจำกัดความยาวไว้แล้ว ดู REQUEST_TEXT_MAX)                                  */
/* ========================================================================== */

const TERMS = [
  "ใช้อุปกรณ์เพื่อการทำงานอย่างเหมาะสม และรับผิดชอบความเสียหายหรือสูญหายจากการใช้งานผิดวิธีหรือความประมาท ตามระเบียบบริษัท",
  "ดูแลตัวเครื่องและอุปกรณ์เสริม เช่น Adapter, Mouse, Keyboard, กระเป๋า และสายเชื่อมต่อให้ครบถ้วน พร้อมแจ้ง IT ทันทีเมื่อชำรุดหรือสูญหาย",
  "ห้ามแกะ ดัดแปลง เปลี่ยนชิ้นส่วน เคลื่อนย้าย ส่งต่อ หรือให้บุคคลอื่นใช้อุปกรณ์โดยไม่ได้รับอนุญาตจากแผนก IT",
  "ห้ามติดตั้ง ลบ หรือแก้ไข Software, ระบบปฏิบัติการ, Antivirus และการตั้งค่าความปลอดภัยด้วยตนเอง ให้ใช้เฉพาะโปรแกรมที่บริษัทอนุญาต",
  "ต้องคืนตัวเครื่องและอุปกรณ์เสริมทั้งหมดเมื่อสิ้นสุดการใช้งาน เปลี่ยนหน้าที่ สิ้นสุดโครงการ ลาออก หรือเมื่อบริษัทเรียกคืน",
  "กรณีอยู่ในความรับผิดชอบของผู้ควบคุมงาน ผู้รับเหมา หรือโครงการ ผู้รับผิดชอบต้องติดตามและส่งคืนให้ครบถ้วน มิฉะนั้นให้ดำเนินการตามระเบียบบริษัท",
];

const BLANK_DATE = "วันที่ ____ / ____ / ______";

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="mb-1 mt-2 text-[12px] font-bold">{children}</h3>;
}

/** ช่องข้อมูลผู้ขอ: ป้ายชื่อ + ค่าบนเส้นประ */
function LineField({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex h-[22px] items-end gap-3">
      <span className="w-[92px] shrink-0 text-[11px] font-bold">{label}</span>
      <span className="h-[22px] min-w-0 flex-1 truncate border-b border-dashed border-slate-500 px-1 pb-0.5 text-[12px]">
        {value || ""}
      </span>
    </div>
  );
}

/**
 * กล่องมุมมนมีหัวข้อ (ใช้ในรายละเอียดคำขอ) สูงคงที่ไม่ขยายตามข้อความ
 * lines = จำนวนบรรทัดของข้อความ (1 = บรรทัดเดียว ตัดท้ายด้วย ...)
 */
function Box({ label, children, lines = 1 }: { label: string; children?: ReactNode; lines?: 1 | 4 }) {
  return (
    <div
      className={`overflow-hidden rounded-lg border border-slate-400 px-2.5 py-1.5 ${
        lines === 1 ? "h-[40px]" : "h-[86px]"
      }`}
    >
      <div className="truncate text-[10px] font-bold">{label}</div>
      <div
        className={`break-words text-[12px] leading-[16px] ${
          lines === 1 ? "truncate" : "line-clamp-4 whitespace-pre-line"
        }`}
      >
        {children}
      </div>
    </div>
  );
}

function CheckBox({ checked, label }: { checked?: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="flex h-4 w-4 items-center justify-center border border-slate-600 text-[11px] leading-none">
        {checked ? "✓" : ""}
      </span>
      <span className="text-[11px] font-bold">{label}</span>
    </span>
  );
}

/** ช่องลงนาม: ข้อความด้านบน เส้นลายเซ็น และวันที่ */
function SignBox({ title, top, signLabel }: { title: string; top: ReactNode; signLabel: string }) {
  return (
    <div className="flex h-[90px] flex-col rounded-lg border border-slate-400 px-3 py-1.5">
      <div className="border-b border-slate-300 pb-1 text-center text-[10px] font-bold">{title}</div>
      <div className="flex-1 pt-1.5 text-[10px]">{top}</div>
      <div className="border-t border-slate-700 pt-1 text-center text-[9px] leading-relaxed">
        {signLabel}
        <br />
        {BLANK_DATE}
      </div>
    </div>
  );
}

function BlankBox({
  label,
  children,
  tall,
  className = "",
}: {
  label: string;
  children?: ReactNode;
  /** กล่องสองบรรทัด (รายละเอียดการรับมอบ) */
  tall?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-lg border border-slate-400 px-2.5 py-1.5 ${
        tall ? "h-[60px]" : "h-[42px]"
      } ${className}`}
    >
      <div className="truncate text-[10px] font-bold">{label}</div>
      {children ?? <div className="mt-3 border-b border-dashed border-slate-500" />}
    </div>
  );
}

export function RequestDocument({ request: r }: { request: DeviceRequest }) {
  return (
    // จอแคบกว่า A4: เลื่อนดูด้านข้างได้ ไม่ย่อ/ขยายเอกสาร
    <div className="overflow-x-auto pb-2 print:overflow-visible print:pb-0">
    <article className="print-area relative mx-auto h-[297mm] w-[210mm] shrink-0 overflow-hidden bg-white px-[12mm] py-[10mm] text-slate-900 shadow-card print:shadow-none">
      {/* ตราประทับใบที่ยกเลิกแล้ว */}
      {r.status === "CANCELLED" && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
        >
          <span className="-rotate-[30deg] rounded-2xl border-[6px] border-rose-500/60 px-10 py-2 text-[72px] font-bold tracking-widest text-rose-500/60">
            ยกเลิก
          </span>
        </div>
      )}

      {/* หัวเอกสาร */}
      <header className="flex items-start gap-5">
        <div className="flex h-[58px] w-[110px] shrink-0 items-center justify-center rounded-xl border-2 border-blue-500 text-xl font-bold text-blue-600">
          IT
        </div>
        <div className="flex-1 pt-1">
          <p className="text-[14px] font-bold">บริษัท ชาญเอ็มอาร์ กรุ๊ป จำกัด</p>
          <p className="text-[10px]">CHAN MR GROUP CO.,LTD.</p>
          <p className="text-[10px]">ต.คลองพระอุดม อ.ลาดหลุมแก้ว จ.ปทุมธานี 12140</p>
        </div>
        <div className="w-[150px] shrink-0 border-l border-slate-300 pl-3 text-[10px] leading-snug">
          <p className="font-bold">เลขที่เอกสาร</p>
          <p>{r.request_no}</p>
          <p className="font-bold">วันที่</p>
          <p>{formatDate(r.created_at)}</p>
        </div>
      </header>

      <h1 className="mt-3 text-center text-[17px] font-bold">ใบคำขอเบิกคอมพิวเตอร์และอุปกรณ์ IT</h1>
      <p className="mt-1 text-[11px] font-bold">เรียน แผนกเทคโนโลยีสารสนเทศ</p>

      {/* ข้อมูลผู้ขอ */}
      <SectionTitle>ข้อมูลผู้ขอ</SectionTitle>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1">
        <LineField label="ชื่อ-นามสกุล" value={r.requester_name} />
        <LineField label="รหัสพนักงาน" value={r.employee_code} />
        <LineField label="แผนก" value={r.department} />
        {/* ระบบยังไม่เก็บตำแหน่ง เว้นไว้ให้เขียน */}
        <LineField label="ตำแหน่ง" />
        <LineField label="ไซต์/สาขา" value={r.location} />
        <LineField label="เบอร์ติดต่อ" value={r.phone} />
      </div>
      <div className="mt-2 flex items-center gap-5">
        <span className="w-[92px] shrink-0 text-[11px] font-bold">ประเภทคำขอ</span>
        {(Object.keys(REQUEST_TYPE_LABEL) as RequestType[]).map((t) => (
          <CheckBox key={t} checked={r.request_type === t} label={REQUEST_TYPE_LABEL[t]} />
        ))}
      </div>

      {/* รายละเอียดคำขอ */}
      <SectionTitle>รายละเอียดคำขอ</SectionTitle>
      <div className="space-y-1.5">
        <div className="grid grid-cols-4 gap-1.5">
          <Box label="ประเภทคำขอ">ขอ{REQUEST_TYPE_LABEL[r.request_type]}</Box>
          <Box label="จำนวน">{r.quantity}</Box>
          <Box label="วันที่ต้องการใช้งาน">{formatDate(r.needed_date)}</Box>
          <Box label="กำหนดคืน">{formatDate(r.return_due)}</Box>
        </div>
        <Box label="ประเภทอุปกรณ์ / รายละเอียด">{r.device_type}</Box>
        <div className="grid grid-cols-2 gap-1.5">
          <Box label="รายละเอียด / เหตุผล" lines={4}>
            {r.details}
          </Box>
          <Box label="โปรแกรมที่ต้องใช้งาน / หมายเหตุเพิ่มเติม" lines={4}>
            {r.programs}
          </Box>
        </div>
        <p className="rounded-lg border border-dashed border-slate-400 px-2.5 py-1 text-[9px]">
          กรณีอุปกรณ์ที่มี Serial Number กรุณาระบุ S/N ให้ครบถ้วน
          เอกสารฉบับนี้ใช้เป็นหลักฐานประกอบการพิจารณาและดำเนินการของแผนก IT
        </p>
      </div>

      {/* การลงนาม */}
      <SectionTitle>การลงนามและผลดำเนินการ</SectionTitle>
      <div className="grid grid-cols-3 gap-2">
        <SignBox title="ผู้ขอเบิก / ผู้ยืม" top="รับรองข้อมูลในคำขอนี้" signLabel="ลายเซ็น / ชื่อผู้ขอ" />
        <SignBox title="ผู้อนุมัติ" top="[ ] อนุมัติ    [ ] ไม่อนุมัติ" signLabel="ลายเซ็น / ชื่อผู้อนุมัติ" />
        <SignBox title="ผู้จัดการแผนก" top="[ ] อนุมัติ    [ ] ไม่อนุมัติ" signLabel="ลายเซ็น / ชื่อผู้จัดการ" />
      </div>

      {/* ข้อตกลง */}
      <SectionTitle>ข้อตกลงและเงื่อนไขการใช้งานอุปกรณ์ IT</SectionTitle>
      <div className="rounded-lg border border-slate-400 px-3 py-2">
        <p className="text-[9px] font-bold">
          ผู้รับมอบตกลงใช้งานและดูแลอุปกรณ์ของบริษัทตามเงื่อนไขต่อไปนี้
        </p>
        <ol className="mt-1 grid grid-cols-2 gap-x-5 gap-y-1">
          {TERMS.map((t, i) => (
            <li key={i} className="flex gap-2 text-[8.5px] leading-snug">
              <span className="font-bold">{i + 1}.</span>
              <span>{t}</span>
            </li>
          ))}
        </ol>
        <div className="mt-2 border-t border-dashed border-slate-400 pt-1.5">
          <CheckBox label="ผู้รับมอบได้ตรวจสอบอุปกรณ์ อ่าน และยอมรับข้อตกลงข้างต้นแล้ว" />
        </div>
      </div>

      {/* การรับมอบ (IT กรอกด้วยมือ) */}
      <SectionTitle>การรับมอบอุปกรณ์จากแผนก IT</SectionTitle>
      <div className="space-y-1.5 rounded-lg border border-slate-400 p-2">
        <div className="grid grid-cols-4 gap-1.5">
          <BlankBox label="วันที่ส่งมอบ" />
          <BlankBox label="เจ้าหน้าที่ IT ผู้ส่งมอบ" />
          <BlankBox label="ผู้รับมอบ" />
          <BlankBox label="ผลการรับมอบ">
            <p className="mt-1 text-[8.5px]">[ ] ครบถ้วน [ ] ไม่ครบ [ ] พบปัญหา</p>
          </BlankBox>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          <BlankBox label="Asset Code" />
          <BlankBox label="Serial Number" />
          <BlankBox label="อุปกรณ์เสริม" className="col-span-2">
            <p className="mt-1 text-[8.5px]">[ ] Adapter [ ] Mouse [ ] Keyboard [ ] กระเป๋า</p>
          </BlankBox>
        </div>
        <BlankBox label="รายละเอียดการรับมอบอุปกรณ์" tall>
          <div className="mt-3 border-b border-dashed border-slate-500" />
          <div className="mt-3 border-b border-dashed border-slate-500" />
        </BlankBox>
        <div className="grid grid-cols-2 gap-1.5">
          {["ผู้ส่งมอบจากแผนก IT", "ผู้รับมอบอุปกรณ์"].map((title) => (
            <div key={title} className="rounded-lg border border-slate-400 px-3 py-1.5">
              <div className="text-center text-[10px] font-bold">{title}</div>
              <div className="mt-6 border-t border-slate-700 pt-1 text-center text-[9px]">
                ลายเซ็น / {BLANK_DATE}
              </div>
            </div>
          ))}
        </div>
      </div>
    </article>
    </div>
  );
}
