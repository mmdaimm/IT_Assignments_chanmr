import type { DeviceRequest } from "@/lib/api";
import { REQUEST_TYPE_LABEL } from "@/lib/constants";
import { formatDate } from "../format";
import { A4Page, CheckBox, DocHeader, DottedLines, InlineField } from "./document-parts";

/* ========================================================================== */
/* ใบเบิก อัพเกรด คอมพิวเตอร์และอุปกรณ์ (หน้า 1 ของแบบฟอร์มจริง) ขนาด A4               */
/* ผู้ขอพิมพ์ไปเซ็น ให้หัวหน้า/ผู้จัดการ/IT ลงความเห็น แล้วอัปโหลดกลับเข้าระบบ          */
/* ช่องรายละเอียด/โปรแกรมมี 3 บรรทัด (ฟอร์มจำกัดความยาวไว้แล้ว ดู REQUEST_TEXT_MAX)     */
/* ========================================================================== */

const APPROVERS = ["หัวหน้างาน/หัวหน้าแผนก", "ผู้จัดการแผนก", "แผนกเทคโนโลยีสารสนเทศ"];

/** ช่องลงความเห็นผู้อนุมัติ (กรอกด้วยมือ) */
function ApprovalBox({ role }: { role: string }) {
  return (
    <div className="flex flex-col rounded-md border border-slate-700 px-3 py-2 text-[12px] leading-[26px]">
      <div className="flex justify-center gap-5">
        <CheckBox label="อนุมัติ" />
        <CheckBox label="ไม่อนุมัติ" />
      </div>
      <div className="flex items-end gap-1">
        <span className="shrink-0">ลงชื่อ</span>
        <span className="h-[24px] flex-1 border-b border-dotted border-slate-600" />
      </div>
      <div className="flex items-end gap-1">
        <span>(</span>
        <span className="h-[24px] flex-1 border-b border-dotted border-slate-600" />
        <span>)</span>
      </div>
      <div className="text-center font-semibold">{role}</div>
      <div className="flex items-end gap-1">
        <span className="shrink-0">วันที่</span>
        <span className="h-[24px] flex-1 border-b border-dotted border-slate-600" />
      </div>
      <div className="flex items-end gap-1">
        <span className="shrink-0">เพิ่มเติม</span>
        <span className="h-[24px] flex-1 border-b border-dotted border-slate-600" />
      </div>
      <div className="h-[24px] border-b border-dotted border-slate-600" />
    </div>
  );
}

export function RequestDocument({ request: r }: { request: DeviceRequest }) {
  // ใบรุ่นเก่า (ยืม/คืน/โอนย้าย) ไม่มีช่องในแบบฟอร์มปัจจุบัน แสดงประเภทเดิมกำกับไว้
  const legacy = r.request_type !== "WITHDRAW" && r.request_type !== "UPGRADE";

  return (
    <A4Page cancelled={r.status === "CANCELLED"}>
      <DocHeader noLabel="เลขที่ :" no={r.request_no} date={formatDate(r.created_at.slice(0, 10))} />

      <h1 className="mt-4 text-center text-[19px] font-bold">ใบเบิก อัพเกรด คอมพิวเตอร์และอุปกรณ์</h1>

      <p className="mt-3 font-semibold">เรียน แผนกเทคโนโลยีสารสนเทศ</p>

      {/* ข้อมูลผู้เบิก */}
      <div className="mt-1 grid grid-cols-[1.35fr_1fr] gap-x-6 pl-8">
        <InlineField label="ข้าพเจ้า" value={r.requester_name} />
        <InlineField label="รหัสพนักงาน" value={r.employee_code} />
        <InlineField label="สังกัด" value={r.department} />
        <InlineField label="ตำแหน่ง" value={r.position} />
        <InlineField label="เบอร์ติดต่อ" value={r.phone} />
        <InlineField label="ประจำสถานที่" value={r.location} />
      </div>

      <div className="mt-3 flex items-center gap-8">
        <span className="font-semibold">มีความประสงค์ที่จะดำเนินการ</span>
        <CheckBox checked={r.request_type === "WITHDRAW"} label="ขอเบิก" />
        <CheckBox checked={r.request_type === "UPGRADE"} label="ขออัพเกรด" />
        {legacy && (
          <span className="text-[11px] text-slate-600">
            (ใบรุ่นเก่า: ขอ{REQUEST_TYPE_LABEL[r.request_type]}
            {r.quantity ? ` จำนวน ${r.quantity}` : ""})
          </span>
        )}
      </div>

      <InlineField className="mt-1" label="ประเภทการเบิก/อัพเกรด" value={r.device_type} />

      <div className="mt-3">
        <p className="font-semibold">
          รายละเอียด{" "}
          <span className="text-[11.5px] font-normal">
            (ในกรณีที่เบิกหมึกเครื่องปริ้นเตอร์ต้องระบุ S/N ด้วยทุกครั้งหากไม่ระบุขออนุญาตไม่อนุมัติ)
          </span>
        </p>
        <DottedLines text={r.details} />
      </div>

      <div className="mt-3">
        <p className="font-semibold">โปรแกรมที่ต้องใช้งาน</p>
        <DottedLines text={r.programs} />
      </div>

      <p className="mt-5 pl-8">จึงเรียนมาเพื่อโปรดพิจารณา และดำเนินการ</p>

      {/* ผู้เบิกเซ็นชื่อ */}
      <div className="mt-6 ml-auto w-[300px] text-[12px] leading-[26px]">
        <div className="flex items-end gap-1">
          <span className="shrink-0">ลงชื่อ</span>
          <span className="h-[24px] flex-1 border-b border-dotted border-slate-600" />
          <span className="shrink-0">ผู้เบิก</span>
        </div>
        <div className="flex items-end gap-1 pl-[34px] pr-[38px]">
          <span>(</span>
          <span className="h-[24px] min-w-0 flex-1 truncate border-b border-dotted border-slate-600 text-center leading-[24px]">
            {r.requester_name}
          </span>
          <span>)</span>
        </div>
        <div className="flex items-end gap-1">
          <span className="shrink-0">วันที่</span>
          <span className="h-[24px] flex-1 border-b border-dotted border-slate-600" />
          <span className="w-[34px] shrink-0" />
        </div>
      </div>

      {/* ช่องลงความเห็นผู้อนุมัติ */}
      <div className="mt-auto grid grid-cols-3 gap-3">
        {APPROVERS.map((role) => (
          <ApprovalBox key={role} role={role} />
        ))}
      </div>
    </A4Page>
  );
}
