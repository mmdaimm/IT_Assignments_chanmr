"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  createDeviceRequest,
  type DeviceRequest,
  type DeviceRequestInput,
  type Profile,
  type RequestType,
  type SettingOption,
} from "@/lib/api";
import { REQUEST_TEXT_MAX, REQUEST_TYPE_LABEL, optionValues } from "@/lib/constants";
import { errorMessage, nullIfBlank, today } from "@/lib/utils";
import { Field, FormError, SelectInput, TextInput, inputClass } from "../components/form-fields";
import { ConfirmDialog } from "../components/confirm-dialog";
import { RequestDocument } from "./[id]/request-document";

type Form = {
  request_type: RequestType;
  device_type: string;
  quantity: string;
  needed_date: string;
  return_due: string;
  details: string;
  programs: string;
};

const EMPTY: Form = {
  request_type: "WITHDRAW",
  device_type: "",
  quantity: "1",
  needed_date: "",
  return_due: "",
  details: "",
  programs: "",
};

const textareaClass = `${inputClass()} h-auto min-h-24 py-2.5 leading-relaxed`;

export function RequestForm({
  profile,
  settings,
}: {
  profile: Profile;
  settings: SettingOption[];
}) {
  const router = useRouter();
  const deviceTypes = optionValues(settings, "DEVICE_TYPE");
  const [form, setForm] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);
  // true = แสดงตัวอย่างเอกสาร (ยังไม่บันทึก) กดยืนยันแล้วจึงบันทึกและออกเลขที่เอกสาร
  const [previewing, setPreviewing] = useState(false);
  // แจ้งเตือนข้อความยาวเกิน (ออกเอกสารไม่ได้จนกว่าจะแก้)
  const [tooLong, setTooLong] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isBorrow = form.request_type === "BORROW";
  const minDate = today();

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const field = (key: Exclude<keyof Form, "request_type">) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      set(key, e.target.value),
  });

  const toInput = (): DeviceRequestInput => ({
    request_type: form.request_type,
    device_type: form.device_type,
    quantity: Number(form.quantity),
    needed_date: form.needed_date,
    return_due: isBorrow ? form.return_due || null : null,
    details: nullIfBlank(form.details),
    programs: nullIfBlank(form.programs),
  });

  // ช่องที่ยาวเกิน REQUEST_TEXT_MAX (ช่องในเอกสาร A4 มีขนาดตายตัว)
  const overLimit = (
    [
      ["รายละเอียด / เหตุผล", form.details],
      ["โปรแกรมที่ต้องใช้งาน / หมายเหตุเพิ่มเติม", form.programs],
    ] as const
  )
    .filter(([, v]) => v.trim().length > REQUEST_TEXT_MAX)
    .map(([label, v]) => `${label}: ${v.trim().length}/${REQUEST_TEXT_MAX} ตัวอักษร`);

  // ขั้นที่ 1: ตรวจฟอร์มแล้วแสดงตัวอย่างเอกสาร (ยังไม่ส่งอะไรไป API)
  const handlePreview = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (overLimit.length > 0) {
      setTooLong(overLimit);
      return;
    }
    if (isBorrow && form.return_due && form.return_due < form.needed_date) {
      setError("กำหนดคืนต้องไม่ก่อนวันที่ต้องการใช้งาน");
      return;
    }
    setPreviewing(true);
    window.scrollTo({ top: 0 });
  };

  const backToForm = () => {
    setPreviewing(false);
    setError(null);
    window.scrollTo({ top: 0 });
  };

  // ขั้นที่ 2: ผู้ใช้ยืนยันจากหน้าตัวอย่าง จึงบันทึกและออกเลขที่เอกสาร
  const handleConfirm = async () => {
    setError(null);
    if (overLimit.length > 0) {
      setPreviewing(false);
      setTooLong(overLimit);
      return;
    }
    setSaving(true);
    try {
      const created = await createDeviceRequest(toInput());
      // ไปหน้าเอกสาร พิมพ์หรือบันทึกเป็น PDF ได้จากหน้านั้น
      router.push(`/request/${created.id}`);
    } catch (err) {
      setError(errorMessage(err, "ส่งใบขอเบิกไม่สำเร็จ"));
      setSaving(false);
    }
  };

  const requester: [string, string | null][] = [
    ["ชื่อ-นามสกุล", `${profile.first_name} ${profile.last_name}`],
    ["รหัสพนักงาน", profile.employee_code],
    ["แผนก", profile.department],
    ["ไซต์/สาขา", profile.location],
    ["เบอร์ติดต่อ", profile.phone],
  ];

  if (previewing) {
    // ตัวอย่างใช้ข้อมูลจากฟอร์ม + โปรไฟล์ เลขที่เอกสารจริงออกตอนยืนยัน
    const now = new Date();
    const draft: DeviceRequest = {
      ...toInput(),
      id: 0,
      request_no: "(ออกเลขเมื่อยืนยัน)",
      employee_id: profile.id,
      requester_name: `${profile.first_name} ${profile.last_name}`,
      employee_code: profile.employee_code,
      department: profile.department,
      location: profile.location,
      phone: profile.phone,
      status: "PENDING",
      cancelled_at: null,
      has_signed: false,
      signed_uploaded_at: null,
      reviewed_by_name: null,
      reviewed_at: null,
      review_note: null,
      created_at: `${now.toLocaleDateString("en-CA")} ${now.toTimeString().slice(0, 5)}`,
    };
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-50 px-5 py-3 dark:bg-amber-500/10">
          <div className="text-xs text-amber-800 dark:text-amber-300">
            <p className="text-sm font-semibold">ตัวอย่างเอกสาร (ยังไม่ได้บันทึก)</p>
            <p className="mt-0.5">ตรวจสอบข้อมูลให้ถูกต้อง แล้วกดยืนยันเพื่อส่งใบขอเบิกและพิมพ์เอกสาร</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={backToForm}
              disabled={saving}
              className="h-10 rounded-lg border border-border bg-card px-4 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              ← กลับไปแก้ไข
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={saving}
              className="h-10 rounded-lg bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              {saving ? "กำลังบันทึก..." : "ยืนยันส่งใบขอเบิก"}
            </button>
          </div>
        </div>
        <FormError>{error}</FormError>
        <RequestDocument request={draft} />
      </div>
    );
  }

  return (
    <>
    <form onSubmit={handlePreview} className="space-y-5">
      {/* ข้อมูลผู้ขอ: มาจากโปรไฟล์ แก้ได้ที่หน้าโปรไฟล์ */}
      <section className="rounded-2xl border border-border bg-card shadow-card">
        <div className="border-b border-border px-6 py-4">
          <h2 className="text-sm font-semibold text-foreground">ข้อมูลผู้ขอ</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            ดึงจากโปรไฟล์ของคุณ ถ้าไม่ถูกต้องแก้ไขได้ที่หน้าโปรไฟล์
          </p>
        </div>
        <dl className="grid gap-x-6 gap-y-3 px-6 py-5 sm:grid-cols-2 lg:grid-cols-3">
          {requester.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[11px] font-medium text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 text-[13px] font-medium text-foreground">{value || "-"}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* รายละเอียดคำขอ */}
      <section className="rounded-2xl border border-border bg-card shadow-card">
        <div className="border-b border-border px-6 py-4">
          <h2 className="text-sm font-semibold text-foreground">รายละเอียดคำขอ</h2>
        </div>
        <div className="space-y-5 px-6 py-5">
          <fieldset>
            <legend className="mb-2 text-xs font-semibold text-foreground">
              ประเภทคำขอ<span className="ml-0.5 text-rose-500">*</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(REQUEST_TYPE_LABEL) as RequestType[]).map((t) => {
                const checked = form.request_type === t;
                return (
                  <label
                    key={t}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-[13px] font-medium transition-colors ${
                      checked
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-foreground hover:bg-muted"
                    }`}
                  >
                    <input
                      type="radio"
                      name="request_type"
                      value={t}
                      checked={checked}
                      onChange={() => set("request_type", t)}
                      className="accent-primary"
                    />
                    {REQUEST_TYPE_LABEL[t]}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="ประเภทอุปกรณ์" required className="lg:col-span-2">
              <SelectInput
                required
                {...field("device_type")}
                placeholder="- เลือกประเภทอุปกรณ์ -"
                options={deviceTypes}
              />
            </Field>
            <Field label="จำนวน" required>
              <TextInput
                type="number"
                required
                min={1}
                max={999}
                step={1}
                inputMode="numeric"
                {...field("quantity")}
              />
            </Field>
            <Field label="วันที่ต้องการใช้งาน" required>
              <TextInput type="date" required min={minDate} {...field("needed_date")} />
            </Field>
            {isBorrow && (
              <Field label="กำหนดคืน" required>
                <TextInput
                  type="date"
                  required
                  min={form.needed_date || minDate}
                  {...field("return_due")}
                />
              </Field>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field label={<>รายละเอียด / เหตุผล <Counter value={form.details} /></>}>
              <textarea
                rows={4}
                maxLength={REQUEST_TEXT_MAX}
                aria-invalid={form.details.trim().length > REQUEST_TEXT_MAX}
                placeholder="เช่น สเปคที่ต้องการ เหตุผลที่ขอ"
                className={`${textareaClass} aria-invalid:border-rose-500 aria-invalid:focus:border-rose-500`}
                {...field("details")}
              />
            </Field>
            <Field label={<>โปรแกรมที่ต้องใช้งาน / หมายเหตุเพิ่มเติม <Counter value={form.programs} /></>}>
              <textarea
                rows={4}
                maxLength={REQUEST_TEXT_MAX}
                aria-invalid={form.programs.trim().length > REQUEST_TEXT_MAX}
                placeholder="เช่น Microsoft Office, AutoCAD"
                className={`${textareaClass} aria-invalid:border-rose-500 aria-invalid:focus:border-rose-500`}
                {...field("programs")}
              />
            </Field>
          </div>

          <FormError>{error}</FormError>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => {
                setForm(EMPTY);
                setError(null);
              }}
              disabled={saving}
              className="h-10 rounded-lg border border-border px-4 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              ล้างข้อมูล
            </button>
            <button
              type="submit"
              className="h-10 rounded-lg bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              ดูตัวอย่างเอกสาร
            </button>
          </div>
        </div>
      </section>
    </form>
      {tooLong && (
        <ConfirmDialog
          tone="danger"
          title="ข้อความยาวเกินกำหนด ออกเอกสารไม่ได้"
          description={
            <>
              ช่องในเอกสารมีขนาดตายตัว กรุณาลดข้อความให้ไม่เกิน {REQUEST_TEXT_MAX} ตัวอักษร
              <ul className="mt-2 list-disc space-y-0.5 pl-5">
                {tooLong.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </>
          }
          cancelLabel={null}
          confirmLabel="ตกลง"
          onConfirm={() => setTooLong(null)}
          onClose={() => setTooLong(null)}
        />
      )}
    </>
  );
}

/** ตัวนับตัวอักษร ช่องในเอกสารมีขนาดตายตัว (สูงสุด 4 บรรทัด) */
function Counter({ value }: { value: string }) {
  const over = value.trim().length > REQUEST_TEXT_MAX;
  return (
    <span className={`ml-1 ${over ? "font-semibold text-rose-600" : "font-normal text-muted-foreground"}`}>
      ({value.trim().length}/{REQUEST_TEXT_MAX}){over && " เกินจำนวนที่กำหนด"}
    </span>
  );
}
