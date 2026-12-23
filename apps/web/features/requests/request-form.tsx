"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  MAX_QUANTITY,
  createDeviceRequest,
  getEmployees,
  type Employee,
  type DeviceRequest,
  type BlankableRequestField,
  type DeviceRequestInput,
  type Profile,
  type NewRequestType,
  type SettingOption,
  type UpgradeDevice,
  upgradeDeviceText,
} from "@/lib/api";
import { REQUEST_TEXT_MAX, optionValues } from "@/lib/constants";
import { errorMessage, nullIfBlank } from "@/lib/utils";
import { Field, FormError, SelectInput, TextInput, inputClass } from "@/components/ui/form-fields";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  BriefcaseIcon,
  HashIcon,
  MapPinIcon,
  PencilIcon,
  PhoneIcon,
  UserIcon,
  UsersIcon,
  type IconProps,
} from "@/components/ui/icons";
import { RequestDocument } from "@/features/requests/documents/request-document";
import {
  TransferFields,
  recipientOptions,
  transferLock,
} from "@/features/requests/transfer-fields";

type Form = {
  position: string;
  request_type: NewRequestType;
  device_type: string;
  /** ขออัพเกรด: id ของอุปกรณ์ที่เลือก (มีเครื่องเดียวไม่ต้องเลือก) */
  upgrade_device_id: string;
  /** ขออัพเกรด: อุปกรณ์ไม่มีในรายชื่ออุปกรณ์ กรอกเอง (ใช้ device_type เป็นประเภท) */
  upgrade_manual: boolean;
  upgrade_device_name: string;
  upgrade_device_serial: string;
  quantity: string;
  needed_date: string;
  return_due: string;
  details: string;
  programs: string;
  /** ขอโอนย้าย: ผู้รับโอน (employees.id) และเครื่องที่จะโอน */
  transfer_to_id: string;
  transfer_device_ids: number[];
};

const EMPTY: Form = {
  position: "",
  request_type: "WITHDRAW",
  device_type: "",
  upgrade_device_id: "",
  upgrade_manual: false,
  upgrade_device_name: "",
  upgrade_device_serial: "",
  quantity: "1",
  needed_date: "",
  return_due: "",
  details: "",
  programs: "",
  transfer_to_id: "",
  transfer_device_ids: [],
};

/**
 * ช่อง "ประเภทคำขอ" ในแบบฟอร์ม
 * disabled = ยังไม่เปิดให้เลือก (แสดงไว้แต่กดไม่ได้) เปิดใช้: ลบ disabled ที่นี่
 * และเอาออกจาก DISABLED_REQUEST_TYPES ใน apps/api/src/routes/requests.ts ด้วย
 */
const REQUEST_TYPES: { value: NewRequestType; label: string; disabled?: boolean }[] = [
  { value: "WITHDRAW", label: "ขอเบิก" },
  { value: "UPGRADE", label: "ขออัพเกรด" },
  { value: "BORROW", label: "ขอยืม" },
  { value: "RETURN", label: "ขอคืน" },
  { value: "TRANSFER", label: "ขอโอนย้าย" },
  { value: "REPAIR", label: "แจ้งซ่อม" },
];

/** วันนี้ตามเวลาเครื่อง (YYYY-MM-DD) ใช้เป็นวันแรกที่เลือกได้ */
const today = () => new Date().toLocaleDateString("en-CA");

const textareaClass = `${inputClass()} h-auto min-h-24 py-2.5 leading-relaxed`;

export function RequestForm({
  profile,
  settings,
  defaultPosition,
  initialType,
  initialDeviceId,
}: {
  profile: Profile;
  settings: SettingOption[];
  /** ตำแหน่งจากใบขอเบิกล่าสุดของผู้ใช้ (ไม่ต้องพิมพ์ซ้ำทุกครั้ง) */
  defaultPosition?: string | null;
  /** มาจากหน้าสแกน QR: ขอคืน/ขออัพเกรด/แจ้งซ่อมเครื่องที่สแกน */
  initialType?: "RETURN" | "UPGRADE" | "REPAIR";
  initialDeviceId?: string;
}) {
  // เครื่องที่ส่งมาต้องเป็นเครื่องที่ผู้ใช้ถืออยู่ ไม่งั้นใช้ฟอร์มปกติ
  const preset = initialType && profile.devices.some((d) => String(d.id) === initialDeviceId);
  const initialForm: Form = {
    ...EMPTY,
    position: defaultPosition ?? "",
    ...(preset && { request_type: initialType, upgrade_device_id: initialDeviceId }),
  };
  const router = useRouter();
  const deviceTypes = optionValues(settings, "DEVICE_TYPE");
  const [form, setForm] = useState<Form>(initialForm);
  const [saving, setSaving] = useState(false);
  // true = แสดงตัวอย่างเอกสาร (ยังไม่บันทึก) กดยืนยันแล้วจึงบันทึกและออกเลขที่เอกสาร
  const [previewing, setPreviewing] = useState(false);
  // ขั้นตอนกรอก: 1 = ตรวจข้อมูลผู้ขอ (+ กรอกตำแหน่ง), 2 = รายละเอียดคำขอ · ขั้น 3 = ตัวอย่างเอกสาร (previewing)
  const [step, setStep] = useState<1 | 2>(1);
  // แจ้งเตือนข้อความยาวเกิน (ออกเอกสารไม่ได้จนกว่าจะแก้)
  const [tooLong, setTooLong] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // แจ้งซ่อมสำเร็จ (ไม่มีเอกสาร จึงอยู่หน้าเดิมแล้วบอกเลขที่ใบ)
  const [sentRepair, setSentRepair] = useState<string | null>(null);
  // ช่องข้อมูลผู้ขอที่เลือกเว้นว่างไว้เขียนเองบนกระดาษ
  const [blanks, setBlanks] = useState<BlankableRequestField[]>([]);
  const toggleBlank = (key: BlankableRequestField) =>
    setBlanks((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  const filled = (key: BlankableRequestField) => (blanks.includes(key) ? null : profile[key]);

  // ขออัพเกรด: เลือกจากอุปกรณ์ที่ผู้ขอถืออยู่ (มีเครื่องเดียว = ใช้เครื่องนั้นเลย)
  // หรือกรอกเอง กรณีอุปกรณ์นอก/ตกหล่นจากการลงทะเบียน (ไม่มีอุปกรณ์ที่จับคู่อยู่ = กรอกเองอย่างเดียว)
  // ช่องกรอกเองไม่บังคับ ว่าง = เว้นไว้เขียนเองในใบ
  const isUpgrade = form.request_type === "UPGRADE";
  // ขอคืน: เลือกอุปกรณ์ที่ถืออยู่เหมือนอัพเกรด แต่ไม่มีแบบกรอกเอง
  const isReturn = form.request_type === "RETURN";
  const isBorrow = form.request_type === "BORROW";
  // แจ้งซ่อม: เลือกเครื่องที่ถืออยู่ + บอกอาการ ไม่มีเอกสาร (ส่งแล้วรอ IT รับเรื่อง)
  const isRepair = form.request_type === "REPAIR";
  // ขอโอนย้าย: ติ๊กเครื่องที่ถืออยู่ (หลายเครื่องได้) + เลือกผู้รับ + เหตุผล
  const isTransfer = form.request_type === "TRANSFER";
  // ไม่มีวันที่ต้องการใช้งาน/โปรแกรม
  const noUsage = isReturn || isRepair || isTransfer;
  // เบิก/ยืมขอได้หลายเครื่องในใบเดียว (IT เลือกเครื่องให้ครบตอนออกใบ) ใบอื่นผูกกับเครื่องที่ถืออยู่ = 1 เครื่อง
  const multiDevice = form.request_type === "WITHDRAW" || isBorrow;
  const quantity = Number(form.quantity);
  const quantityValid = Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_QUANTITY;
  const pickHeld = isUpgrade || isReturn || isRepair;
  const myDevices = profile.devices;
  const upgradeManual = isUpgrade && (myDevices.length === 0 || form.upgrade_manual);
  const manualName = nullIfBlank(form.upgrade_device_name);
  const manualSerial = nullIfBlank(form.upgrade_device_serial);
  const upgradeDevice: UpgradeDevice | null = upgradeManual
    ? manualName || manualSerial
      ? {
          id: null,
          device_type: form.device_type,
          device_name: manualName ?? "",
          brand: null,
          model: null,
          serial_number: manualSerial,
          teamview_id: null,
        }
      : null
    : myDevices.length === 1
      ? myDevices[0]
      : (myDevices.find((d) => String(d.id) === form.upgrade_device_id) ?? null);

  // เครื่องที่ขอคืน/อัพเกรดไม่ได้ตอนนี้ (ตรงกับที่ API ตรวจ) คืนเหตุผล หรือ null = เลือกได้
  // ขอคืน: มีใบขอคืนค้างอยู่ หรือมีใบขออัพเกรดรออนุมัติ · ขออัพเกรด: มีใบขอคืนค้างอยู่
  const heldLock = (d: (typeof myDevices)[number]) =>
    isRepair
      ? null
      : d.open_transfer_no
      ? `อยู่ในใบโอนย้าย ${d.open_transfer_no}`
      : d.open_return_no
      ? `มีใบขอคืนค้างอยู่ ${d.open_return_no}`
      : isReturn && d.open_upgrade_no
        ? `มีใบขออัพเกรดรออนุมัติ ${d.open_upgrade_no}`
        : null;
  const heldDevice = upgradeManual
    ? null
    : (myDevices.find((d) => d.id === upgradeDevice?.id) ?? null);
  const heldLockText = heldDevice ? heldLock(heldDevice) : null;

  // ขอโอนย้าย: รายชื่อผู้รับ โหลดครั้งแรกที่เลือกประเภทนี้
  const [employees, setEmployees] = useState<Employee[] | null>(null);
  useEffect(() => {
    if (!isTransfer || employees) return;
    let alive = true;
    getEmployees()
      .then((list) => alive && setEmployees(list))
      .catch((err) => alive && setError(errorMessage(err, "โหลดรายชื่อพนักงานไม่สำเร็จ")));
    return () => {
      alive = false;
    };
  }, [isTransfer, employees]);
  const recipients = employees ? recipientOptions(employees, profile.id) : null;
  const recipient = employees?.find((e) => String(e.id) === form.transfer_to_id) ?? null;
  const transferDevices = myDevices.filter((d) => form.transfer_device_ids.includes(d.id));
  const toggleTransferDevice = (id: number) =>
    set(
      "transfer_device_ids",
      form.transfer_device_ids.includes(id)
        ? form.transfer_device_ids.filter((x) => x !== id)
        : [...form.transfer_device_ids, id],
    );

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const field = (
    key: Exclude<keyof Form, "request_type" | "upgrade_manual" | "transfer_device_ids">,
  ) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      set(key, e.target.value),
  });

  const toInput = (): DeviceRequestInput => ({
    position: nullIfBlank(form.position),
    request_type: form.request_type,
    // ขออัพเกรด: ประเภทของอุปกรณ์ที่เลือก (API ใช้ของจริงจาก DB อยู่แล้ว)
    device_type: isTransfer
      ? [...new Set(transferDevices.map((d) => d.device_type))].join(", ").slice(0, 100)
      : pickHeld && !upgradeManual
        ? (upgradeDevice?.device_type ?? "")
        : form.device_type,
    upgrade_device_id: pickHeld && !upgradeManual ? (upgradeDevice?.id ?? null) : null,
    upgrade_device_name: upgradeManual ? manualName : null,
    upgrade_device_serial: upgradeManual ? manualSerial : null,
    // ขอคืน: ไม่มีวันที่ต้องการใช้งาน/โปรแกรม (ช่องในใบเว้นว่าง) แต่มีจำนวนและกำหนดคืน
    quantity: isRepair ? null : isTransfer ? form.transfer_device_ids.length : multiDevice ? quantity : 1,
    needed_date: noUsage ? null : form.needed_date || null,
    // กำหนดคืน: ขอยืม = วันที่ต้องคืน, ขอคืน = วันที่จะนำเครื่องมาคืน
    return_due: isBorrow || isReturn ? form.return_due || null : null,
    details: nullIfBlank(form.details),
    programs: noUsage ? null : nullIfBlank(form.programs),
    blank_fields: blanks,
    ...(isTransfer && {
      transfer_to_id: form.transfer_to_id ? Number(form.transfer_to_id) : null,
      transfer_device_ids: form.transfer_device_ids,
    }),
  });

  // ช่องที่ยาวเกิน REQUEST_TEXT_MAX (ช่องในเอกสาร A4 มีขนาดตายตัว)
  const overLimit = (
    [
      ["รายละเอียด", form.details],
      ["โปรแกรมที่ต้องใช้งาน", noUsage ? "" : form.programs],
    ] as const
  )
    .filter(([, v]) => v.trim().length > REQUEST_TEXT_MAX)
    .map(([label, v]) => `${label}: ${v.trim().length}/${REQUEST_TEXT_MAX} ตัวอักษร`);

  // ขั้นที่ 1: ตรวจฟอร์มแล้วแสดงตัวอย่างเอกสาร (ยังไม่ส่งอะไรไป API)
  const handlePreview = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    // กด Enter ในช่องตำแหน่ง (ขั้นที่ 1) = ไปขั้นถัดไป ยังไม่ตรวจรายละเอียดคำขอ
    if (step === 1) {
      setStep(2);
      return;
    }
    setError(null);
    if (overLimit.length > 0) {
      setTooLong(overLimit);
      return;
    }
    if (isUpgrade && !upgradeManual && !upgradeDevice) {
      setError("กรุณาเลือกอุปกรณ์ที่ต้องการอัพเกรด");
      return;
    }
    if (pickHeld && heldLockText) {
      setError(`อุปกรณ์นี้${heldLockText} จึง${isReturn ? "ขอคืน" : "ขออัพเกรด"}ไม่ได้`);
      return;
    }
    if ((isReturn || isRepair) && !upgradeDevice) {
      setError(
        myDevices.length === 0
          ? `คุณไม่มีอุปกรณ์ที่ถืออยู่ในระบบ จึง${isRepair ? "แจ้งซ่อม" : "ส่งใบขอคืน"}ไม่ได้`
          : `กรุณาเลือกอุปกรณ์ที่ต้องการ${isRepair ? "แจ้งซ่อม" : "คืน"}`,
      );
      return;
    }
    if (isTransfer) {
      if (form.transfer_device_ids.length === 0) {
        setError("กรุณาเลือกอุปกรณ์ที่ต้องการโอนย้ายอย่างน้อย 1 เครื่อง");
        return;
      }
      if (!form.transfer_to_id) {
        setError("กรุณาเลือกผู้รับโอน");
        return;
      }
      if (!form.details.trim()) {
        setError("กรุณาระบุเหตุผลการโอนย้าย");
        return;
      }
    }
    if (isRepair) {
      if (!form.details.trim()) {
        setError("กรุณาระบุอาการหรือปัญหาที่พบ");
        return;
      }
      // ไม่มีเอกสาร ส่งเลย
      void sendRepair();
      return;
    }
    if (multiDevice && !quantityValid) {
      setError(
        quantity > MAX_QUANTITY
          ? `จำนวนมากเกินไป (ไม่เกิน ${MAX_QUANTITY} เครื่องต่อใบ)`
          : "จำนวนต้องเป็นจำนวนเต็มตั้งแต่ 1 เครื่องขึ้นไป",
      );
      return;
    }
    if ((isBorrow || isReturn) && !form.return_due) {
      setError("กรุณาระบุกำหนดคืน");
      return;
    }
    const input = toInput();
    if (input.return_due && input.needed_date && input.return_due < input.needed_date) {
      setError("กำหนดคืนต้องไม่ก่อนวันที่ต้องการใช้งาน");
      return;
    }
    setPreviewing(true);
    window.scrollTo({ top: 0 });
  };

  const sendRepair = async () => {
    setSaving(true);
    setSentRepair(null);
    try {
      const created = await createDeviceRequest(toInput());
      setForm(initialForm);
      setSentRepair(created.request_no);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "แจ้งซ่อมไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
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
      // ล้างฟอร์มก่อนออกจากหน้า: Next เก็บ state ของหน้านี้ไว้ (Activity)
      // ไม่ล้าง = กลับมาแล้วค้างที่หน้าตัวอย่าง "กำลังบันทึก..."
      setForm(initialForm);
      setPreviewing(false);
      setStep(1);
      setSaving(false);
      // ไปหน้าเอกสาร พิมพ์หรือบันทึกเป็น PDF ได้จากหน้านั้น
      router.push(`/request/${created.id}`);
    } catch (err) {
      setError(errorMessage(err, "ส่งใบขอไม่สำเร็จ"));
      setSaving(false);
    }
  };

  // blankable = เลือกเว้นว่างไว้เขียนเองได้ (ชื่อและรหัสพนักงานต้องมีเสมอ)
  const requester: {
    label: string;
    value: string | null;
    icon: React.FC<IconProps>;
    blankable?: BlankableRequestField;
  }[] = [
    { label: "รหัสพนักงาน", value: profile.employee_code, icon: HashIcon },
    { label: "ชื่อ-นามสกุล", value: `${profile.first_name} ${profile.last_name}`, icon: UserIcon },
    { label: "แผนก", value: profile.department, icon: UsersIcon, blankable: "department" },
    { label: "ไซต์/สาขา", value: profile.location, icon: MapPinIcon, blankable: "location" },
    { label: "เบอร์ติดต่อ", value: profile.phone, icon: PhoneIcon, blankable: "phone" },
  ];

  if (previewing) {
    // ตัวอย่างใช้ข้อมูลจากฟอร์ม + โปรไฟล์ เลขที่เอกสารจริงออกตอนยืนยัน
    const now = new Date();
    const draft: DeviceRequest = {
      ...toInput(),
      id: 0,
      upgrade_device: pickHeld ? upgradeDevice : null,
      request_no: "(ออกเลขเมื่อยืนยัน)",
      employee_id: profile.id,
      requester_name: `${profile.first_name} ${profile.last_name}`,
      employee_code: profile.employee_code,
      department: filled("department"),
      location: filled("location"),
      phone: filled("phone"),
      email: profile.email,
      status: "PENDING",
      cancelled_at: null,
      has_signed: false,
      signed_uploaded_at: null,
      reviewed_by_name: null,
      reviewed_at: null,
      review_note: null,
      reupload_note: null,
      reupload_by_name: null,
      reupload_at: null,
      repair_accepted_at: null,
      repair_accepted_by_name: null,
      on_behalf_by_name: null,
      issued_at: null,
      issued_by_name: null,
      receipt_device_id: null,
      receipt_items: null,
      receipt_device_name: null,
      receipt_brand: null,
      receipt_model: null,
      receipt_serial: null,
      receipt_code: null,
      receipt_spec: null,
      receipt_accessories: [],
      receipt_result: null,
      return_assignment_id: null,
      transfer_to_id: recipient?.id ?? null,
      transfer_to_name: recipient ? `${recipient.first_name} ${recipient.last_name}` : null,
      transfer_to_code: recipient?.employee_code ?? null,
      transfer_to_department: recipient?.department ?? null,
      transfer_items: isTransfer
        ? form.transfer_device_ids.flatMap((id, i) => {
            const d = myDevices.find((x) => x.id === id);
            return d
              ? [
                  {
                    item_no: i + 1,
                    device_id: d.id,
                    device_name: upgradeDeviceText({ ...d, serial_number: null }),
                    brand: d.brand,
                    model: d.model,
                    serial: d.serial_number,
                    code: d.asset_code,
                    spec: null,
                  },
                ]
              : [];
          })
        : null,
      receipt_upgrade_items: null,
      has_receipt: false,
      docs_locked: false,
      file_locked: false,
      self_approved: false,
      recipient_approved: false,
      docs_waived_at: null,
      docs_waived_by_name: null,
      docs_waived_note: null,
      return_recorded_at: null,
      receipt_uploaded_at: null,
      created_at: `${now.toLocaleDateString("en-CA")} ${now.toTimeString().slice(0, 5)}`,
    };
    return (
      <div className="space-y-4">
        <FormSteps current={3} />
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-50 px-5 py-3 dark:bg-amber-500/10">
          <div className="text-xs text-amber-800 dark:text-amber-300">
            <p className="text-sm font-semibold">ตัวอย่างเอกสาร (ยังไม่ได้บันทึก)</p>
            <p className="mt-0.5">ตรวจสอบข้อมูลให้ถูกต้อง แล้วกดยืนยันเพื่อส่งใบขอและพิมพ์เอกสาร</p>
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
              {saving ? "กำลังบันทึก..." : "ยืนยันส่งใบขอ"}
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
      <FormSteps current={step} onBack={step === 2 ? () => setStep(1) : undefined} />
      {/* ขั้น 1 ข้อมูลผู้ขอ → ขั้น 2 รายละเอียดคำขอ (ฟอร์มเดียวกัน แสดงทีละขั้น ค่าที่กรอกไม่หาย) */}
      <section className="rounded-2xl border border-border bg-card shadow-card">
        <div className="border-b border-border px-6 py-4">
          <h2 className="text-sm font-semibold text-foreground">
            {step === 1 ? "ข้อมูลผู้ขอ" : "รายละเอียดคำขอ"}
          </h2>
        </div>
        {/* ข้อมูลผู้ขอ: มาจากโปรไฟล์ แก้ได้ที่หน้าโปรไฟล์ */}
        {step === 1 ? (
        <div className="px-6 py-5">
          <p className="text-xs text-muted-foreground">
            ดึงจากโปรไฟล์ของคุณ ถ้าไม่ถูกต้องแก้ไขได้ที่หน้าโปรไฟล์ (ยกเว้นตำแหน่งที่กรอกในใบนี้)
            · ติ๊ก &quot;เว้นว่างไว้เขียนเอง&quot; ถ้าไม่ต้องการให้ระบบใส่ช่องนั้นในใบ
          </p>
        {/* การ์ดขนาดเท่ากัน 3 คอลัมน์: แถวแรก รหัส ชื่อ แผนก / แถวสอง ตำแหน่ง(กรอก) ไซต์ เบอร์ */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {requester.slice(0, 3).map((r) => (
            <RequesterTile
              key={r.label}
              {...r}
              isBlank={r.blankable !== undefined && blanks.includes(r.blankable)}
              onToggleBlank={r.blankable ? () => toggleBlank(r.blankable!) : undefined}
            />
          ))}
          {/* ตำแหน่ง: ช่องเดียวที่กรอกในใบนี้ */}
          <label className="flex cursor-text gap-3 rounded-xl border-2 border-primary/60 bg-primary/5 px-4 py-2.5 shadow-sm ring-primary/20 transition focus-within:border-primary focus-within:ring-4">
            <BriefcaseIcon size={16} className="mt-0.5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-primary">ตำแหน่ง</span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                  <PencilIcon size={10} />
                  กรอกในใบนี้
                </span>
              </div>
              <input
                maxLength={100}
                placeholder="เช่น เจ้าหน้าที่บัญชี"
                {...field("position")}
                className="mt-0.5 block w-full bg-transparent text-sm font-medium text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground"
              />
            </div>
          </label>
          {requester.slice(3).map((r) => (
            <RequesterTile
              key={r.label}
              {...r}
              isBlank={r.blankable !== undefined && blanks.includes(r.blankable)}
              onToggleBlank={r.blankable ? () => toggleBlank(r.blankable!) : undefined}
            />
          ))}
        </div>
          <div className="mt-5 flex justify-end border-t border-border pt-4">
            <button
              type="button"
              onClick={() => {
                setStep(2);
                window.scrollTo({ top: 0 });
              }}
              className="h-10 rounded-lg bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
            >
              ถัดไป →
            </button>
          </div>
        </div>
        ) : (
        <div className="space-y-5 px-6 py-5">
          {/* สรุปผู้ขอจากขั้นที่ 1 กดแก้ไขเพื่อย้อนกลับ */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 px-4 py-2.5 text-xs">
            <span className="text-muted-foreground">
              ผู้ขอ:{" "}
              <span className="font-medium text-foreground">
                {profile.first_name} {profile.last_name}
              </span>
              {" · "}
              {[profile.employee_code, form.position.trim() || "ยังไม่กรอกตำแหน่ง"].join(" · ")}
            </span>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <PencilIcon size={11} />
              แก้ไขข้อมูลผู้ขอ
            </button>
          </div>
          <fieldset>
            <legend className="mb-2 text-xs font-semibold text-foreground">
              ประเภทคำขอ<span className="ml-0.5 text-rose-500">*</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {REQUEST_TYPES.map(({ value: t, label, disabled }) => {
                const checked = form.request_type === t;
                return (
                  <label
                    key={t}
                    title={disabled ? "ยังไม่เปิดใช้งาน" : undefined}
                    className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-[13px] font-medium transition-colors ${
                      disabled
                        ? "cursor-not-allowed border-border text-muted-foreground opacity-50"
                        : checked
                          ? "cursor-pointer border-primary bg-primary/10 text-primary"
                          : "cursor-pointer border-border text-foreground hover:bg-muted"
                    }`}
                  >
                    <input
                      type="radio"
                      name="request_type"
                      value={t}
                      checked={checked}
                      disabled={disabled}
                      onChange={() => {
                        set("request_type", t);
                        setSentRepair(null);
                      }}
                      className="accent-primary"
                    />
                    {label}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {upgradeManual ? (
              // อุปกรณ์ไม่มีในรายชื่ออุปกรณ์: เลือกประเภท + กรอกชื่อ/S/N เอง (ไม่บังคับ ว่าง = เขียนเองในใบ)
              <>
                <Field label="ประเภทอุปกรณ์">
                  <SelectInput
                    {...field("device_type")}
                    placeholder="- เลือกประเภทอุปกรณ์ -"
                    options={deviceTypes}
                  />
                </Field>
                <Field label="ชื่ออุปกรณ์ / ยี่ห้อ รุ่น">
                  <TextInput
                    maxLength={150}
                    placeholder="เช่น Dell Latitude 5440"
                    {...field("upgrade_device_name")}
                  />
                </Field>
                <Field label="S/N">
                  <TextInput
                    maxLength={100}
                    placeholder="เช่น 5CG1234XYZ"
                    {...field("upgrade_device_serial")}
                  />
                </Field>
              </>
            ) : isTransfer ? (
              <TransferFields
                className="sm:col-span-2 lg:col-span-4"
                devices={myDevices.map((d) => ({
                  id: d.id,
                  label: `${d.device_type} · ${upgradeDeviceText(d)}${d.asset_code ? ` · ${d.asset_code}` : ""}`,
                  lock: transferLock(d),
                }))}
                picked={form.transfer_device_ids}
                onToggle={toggleTransferDevice}
                recipients={recipients}
                recipientId={form.transfer_to_id}
                onRecipient={(id) => set("transfer_to_id", id)}
              />
            ) : pickHeld && !(noUsage && myDevices.length === 0) ? (
              <Field
                label={
                  isReturn
                    ? "อุปกรณ์ที่ต้องการคืน"
                    : isRepair
                      ? "อุปกรณ์ที่ต้องการแจ้งซ่อม"
                      : "อุปกรณ์ที่ต้องการอัพเกรด"
                }
                required
                className="sm:col-span-2"
              >
                {myDevices.length === 1 ? (
                  // มีเครื่องเดียว แสดงเลย ไม่ต้องเลือก
                  <>
                    <p className="flex min-h-10 items-center rounded-lg border border-border bg-muted/40 px-3 text-[13px] font-medium text-foreground">
                      {myDevices[0].device_type} · {upgradeDeviceText(myDevices[0])}
                    </p>
                    {heldLockText && (
                      <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">
                        อุปกรณ์นี้{heldLockText} จึง{isReturn ? "ขอคืน" : "ขออัพเกรด"}ไม่ได้
                        {heldDevice?.open_transfer_no
                          ? " (รอ IT ดำเนินการใบโอนย้าย)"
                          : heldDevice?.open_return_no
                          ? " (รอ IT ดำเนินการใบขอคืน)"
                          : " (ยกเลิกใบขออัพเกรดก่อนจึงจะขอคืนได้)"}
                      </p>
                    )}
                  </>
                ) : (
                  <SelectInput
                    required
                    {...field("upgrade_device_id")}
                    placeholder="- เลือกอุปกรณ์ของคุณ -"
                    options={myDevices.map((d) => {
                      // เครื่องที่มีใบขอคืนค้าง / ใบอัพเกรดรออนุมัติ (ตอนขอคืน) เลือกไม่ได้
                      const lock = heldLock(d);
                      return {
                        value: String(d.id),
                        label: `${d.device_type} · ${upgradeDeviceText(d)}${lock ? ` (${lock})` : ""}`,
                        disabled: !!lock,
                      };
                    })}
                  />
                )}
              </Field>
            ) : noUsage ? (
              <p className="rounded-lg border border-amber-500/40 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-800 sm:col-span-2 lg:col-span-4 dark:bg-amber-500/10 dark:text-amber-300">
                คุณไม่มีอุปกรณ์ที่ถืออยู่ในระบบ จึง{isRepair ? "แจ้งซ่อม" : "ส่งใบขอคืน"}ไม่ได้ หากถืออุปกรณ์ของบริษัทอยู่กรุณาติดต่อทีม IT
              </p>
            ) : (
              <Field label="ประเภทอุปกรณ์" required>
                <SelectInput
                  required
                  {...field("device_type")}
                  placeholder="- เลือกประเภทอุปกรณ์ -"
                  options={deviceTypes}
                />
              </Field>
            )}
            {isUpgrade && (
              <div className="sm:col-span-2 lg:col-span-4">
                {myDevices.length === 0 ? (
                  <p className="rounded-lg border border-amber-500/40 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                    คุณยังไม่มีอุปกรณ์ที่จับคู่อยู่ในระบบ กรอกข้อมูลอุปกรณ์ที่ต้องการอัพเกรดเอง
                    (ไม่กรอก = เว้นว่างไว้เขียนเองในใบ)
                  </p>
                ) : (
                  // ทำให้เด่น: ผู้ขอหลายคนมีอุปกรณ์นอกที่ไม่ได้ลงทะเบียน
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border-2 px-4 py-3 transition-colors ${
                      form.upgrade_manual
                        ? "border-amber-500 bg-amber-50 dark:bg-amber-500/10"
                        : "border-dashed border-amber-500/60 hover:bg-amber-50/60 dark:hover:bg-amber-500/5"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={form.upgrade_manual}
                      onChange={(e) => set("upgrade_manual", e.target.checked)}
                      className="mt-0.5 h-4.5 w-4.5 shrink-0 accent-amber-600"
                    />
                    <span>
                      <span className="block text-[13px] font-semibold text-amber-800 dark:text-amber-300">
                        อุปกรณ์ที่ต้องการอัพเกรดไม่มีในรายการ
                      </span>
                    </span>
                  </label>
                )}
              </div>
            )}
            {/* เบิก/ยืมกรอกจำนวนได้ตั้งแต่ 1 เครื่อง (ไม่จำกัด) · คืน/อัพเกรดผูกกับเครื่องที่ถืออยู่ = ใบละ 1 เครื่อง */}
            {!isRepair && !isTransfer &&
              (multiDevice ? (
                <Field label="จำนวน" required>
                  <TextInput
                    type="number"
                    min={1}
                    step={1}
                    required
                    {...field("quantity")}
                  />
                </Field>
              ) : (
                <Field label="จำนวน">
                  <TextInput type="number" value="1" disabled readOnly />
                </Field>
              ))}
            {!noUsage && (
              <Field label="วันที่ต้องการใช้งาน">
                <TextInput type="date" min={today()} {...field("needed_date")} />
              </Field>
            )}
            {(isBorrow || isReturn) && (
              <Field label={isReturn ? "กำหนดคืน (วันที่จะนำเครื่องมาคืน)" : "กำหนดคืน"} required>
                <TextInput
                  type="date"
                  required
                  min={form.needed_date || today()}
                  {...field("return_due")}
                />
              </Field>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field
              label={
                <>
                  {isRepair ? "อาการ / ปัญหาที่พบ" : isTransfer ? "เหตุผลการโอนย้าย" : "รายละเอียด"}{" "}
                  <Counter value={form.details} />
                </>
              }
              required={isRepair || isTransfer}
            >
              <textarea
                rows={4}
                maxLength={REQUEST_TEXT_MAX}
                aria-invalid={form.details.trim().length > REQUEST_TEXT_MAX}
                placeholder={
                  isRepair
                    ? "เช่น เปิดไม่ติด, จอมีเส้น, แบตเตอรี่เสื่อม ชาร์จไม่เข้า (บอกว่าเริ่มเป็นเมื่อไร และเป็นตลอดหรือบางครั้ง)"
                    : isTransfer
                    ? "เช่น ย้ายแผนก ส่งต่องานให้ผู้รับ, ลาออก ส่งมอบเครื่องให้คนที่มาแทน"
                    : isUpgrade
                    ? "เช่น ต้องการเพิ่ม RAM เป็น 32 GB เพราะเครื่องช้าเวลาเปิดโปรแกรมออกแบบ"
                    : isReturn
                      ? "เหตุผลที่คืน เช่น ลาออก, ยืมครบกำหนด, ไม่ได้ใช้งานแล้ว และสภาพเครื่อง/อุปกรณ์เสริมที่นำมาคืน"
                      : isBorrow
                        ? "เช่น ยืมไปใช้งานนอกสถานที่ / งานอบรม สเปคที่ต้องการ"
                        : "เช่น สเปคที่ต้องการ เหตุผลที่ขอ (เบิกหมึกเครื่องปริ้นเตอร์ต้องระบุ S/N ทุกครั้ง)"
                }
                className={`${textareaClass} aria-invalid:border-rose-500 aria-invalid:focus:border-rose-500`}
                {...field("details")}
              />
            </Field>
            {!noUsage && (
            <Field label={<>โปรแกรมที่ต้องใช้งาน <Counter value={form.programs} /></>}>
              <textarea
                rows={4}
                maxLength={REQUEST_TEXT_MAX}
                aria-invalid={form.programs.trim().length > REQUEST_TEXT_MAX}
                placeholder="เช่น Microsoft Office, AutoCAD"
                className={`${textareaClass} aria-invalid:border-rose-500 aria-invalid:focus:border-rose-500`}
                {...field("programs")}
              />
            </Field>
            )}
          </div>

          <FormError>{error}</FormError>
          {sentRepair && (
            <p
              role="status"
              className="rounded-lg border border-emerald-500/30 bg-emerald-50 px-4 py-2.5 text-[13px] text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300"
            >
              ส่งใบแจ้งซ่อม <span className="font-semibold">{sentRepair}</span> แล้ว รอฝ่าย IT รับเรื่อง
              ติดตามสถานะได้ที่ตาราง &quot;ใบขอของฉัน&quot; ด้านล่าง
            </p>
          )}

          <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => setStep(1)}
              disabled={saving}
              className="h-10 rounded-lg border border-border px-4 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              ← ย้อนกลับ
            </button>
            <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setForm(initialForm);
                setBlanks([]);
                setError(null);
                setSentRepair(null);
              }}
              disabled={saving}
              className="h-10 rounded-lg border border-border px-4 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              ล้างข้อมูล
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              {isRepair ? (saving ? "กำลังส่ง..." : "ส่งใบแจ้งซ่อม") : "ดูตัวอย่างเอกสาร"}
            </button>
            </div>
          </div>
        </div>
        )}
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

/** ตัวนับตัวอักษร ช่องในเอกสารมีขนาดตายตัว (สูงสุด 3 บรรทัด) */
function Counter({ value }: { value: string }) {
  const over = value.trim().length > REQUEST_TEXT_MAX;
  return (
    <span className={`ml-1 ${over ? "font-semibold text-rose-600" : "font-normal text-muted-foreground"}`}>
      ({value.trim().length}/{REQUEST_TEXT_MAX}){over && " เกินจำนวนที่กำหนด"}
    </span>
  );
}

/** การ์ดข้อมูลผู้ขอ 1 ช่อง + สวิตช์ "เว้นว่างไว้เขียนเอง" มุมขวาบน (ถ้ามี) */
function RequesterTile({
  label,
  value,
  icon: Icon,
  isBlank = false,
  onToggleBlank,
}: {
  label: string;
  value: string | null;
  icon: React.FC<IconProps>;
  isBlank?: boolean;
  onToggleBlank?: () => void;
}) {
  return (
    <div
      className={`flex gap-3 rounded-xl border px-4 py-3 transition-colors ${
        isBlank ? "border-dashed border-border bg-transparent" : "border-border bg-muted/40"
      }`}
    >
      <Icon size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs text-muted-foreground">{label}</span>
          {onToggleBlank && (
            <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
              <input
                type="checkbox"
                checked={isBlank}
                onChange={onToggleBlank}
                className="h-3.5 w-3.5"
              />
              เว้นว่างไว้เขียนเอง
            </label>
          )}
        </div>
        <p
          className={`mt-0.5 truncate text-sm font-medium ${
            isBlank ? "text-muted-foreground line-through" : "text-foreground"
          }`}
        >
          {value || "-"}
        </p>
      </div>
    </div>
  );
}

/** ขั้นตอนการกรอกใบขอ: ข้อมูลผู้ขอ → รายละเอียดคำขอ → ตัวอย่างเอกสาร */
const FORM_STEPS = ["ข้อมูลผู้ขอ", "รายละเอียดคำขอ", "ตัวอย่างเอกสาร"] as const;

function FormSteps({ current, onBack }: { current: 1 | 2 | 3; onBack?: () => void }) {
  return (
    <ol className="flex items-center gap-2 rounded-2xl border border-border bg-card px-5 py-3.5 shadow-card">
      {FORM_STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        // ขั้นที่ 1 กดย้อนกลับได้จากขั้นที่ 2
        const clickable = done && n === 1 && onBack;
        const content = (
          <>
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-2xs font-semibold ${
                active
                  ? "bg-primary text-primary-foreground"
                  : done
                    ? "bg-emerald-500 text-white"
                    : "bg-muted text-muted-foreground"
              }`}
            >
              {done ? "✓" : n}
            </span>
            <span
              className={`whitespace-nowrap text-xs ${
                active ? "font-semibold text-foreground" : "text-muted-foreground"
              } ${active ? "" : "hidden sm:inline"}`}
            >
              {label}
            </span>
          </>
        );
        return (
          <li key={label} className="flex min-w-0 flex-1 items-center gap-2 last:flex-none">
            {clickable ? (
              <button type="button" onClick={onBack} className="flex items-center gap-2 hover:underline">
                {content}
              </button>
            ) : (
              <span className="flex items-center gap-2" aria-current={active ? "step" : undefined}>
                {content}
              </span>
            )}
            {n < FORM_STEPS.length && (
              <span className={`h-px flex-1 ${done ? "bg-emerald-500" : "bg-border"}`} />
            )}
          </li>
        );
      })}
    </ol>
  );
}
