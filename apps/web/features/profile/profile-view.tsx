"use client";

import {
  useState,
  type ComponentType,
  type FormEvent,
  type ReactNode,
} from "react";
import { useServerState } from "@/hooks";
import { ZoomableImage } from "@/components/ui/image-lightbox";
import {
  CURRENT_USER_CHANGED,
  PICTURE_SLOTS,
  fileUrl,
  updateProfile,
  type Profile,
  type DeviceRequest,
  type ProfileDevice,
  type SettingOption,
} from "@/lib/api";
import { RequestHistory, requestHistoryNote } from "@/features/profile/request-history";
import {
  EMPLOYEE_STATUS_BADGE,
  EMPLOYEE_STATUS_LABEL,
  closedOptionValues,
  hasSpecs,
  optionValues,
  withCurrent,
} from "@/lib/constants";
import { errorMessage, nullIfBlank } from "@/lib/utils";
import {
  Field,
  FormError,
  SelectInput,
  TextInput,
} from "@/components/ui/form-fields";
import {
  DetailDialog,
  DetailEmpty,
  RichContent,
} from "@/components/ui/detail-dialog";
import { BorrowBadge } from "@/components/ui/borrow-badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { ReturnBadge } from "@/components/ui/return-badge";
import {
  AlertTriangleIcon,
  BriefcaseIcon,
  CalendarIcon,
  ChevronRightIcon,
  HashIcon,
  LaptopIcon,
  Link2Icon,
  LockIcon,
  MailIcon,
  MapPinIcon,
  PencilIcon,
  PhoneIcon,
  UserIcon,
  type IconProps,
} from "@/components/ui/icons";

/* ========================================================================== */
/* หน้าข้อมูลส่วนตัว: ข้อมูลของคนที่ log in อยู่ + อุปกรณ์ที่ถืออยู่                  */
/* แก้ได้เฉพาะ ชื่อ-นามสกุล, เบอร์โทร, แผนก, สถานที่, อีเมล (API บังคับเหมือนกัน)     */
/* ========================================================================== */

type ProfileForm = {
  first_name: string;
  last_name: string;
  location: string;
  phone: string;
  email: string;
};

const toForm = (p: Profile): ProfileForm => ({
  first_name: p.first_name,
  last_name: p.last_name,
  location: p.location ?? "",
  phone: p.phone ?? "",
  email: p.email ?? "",
});

export function ProfileView({
  profile: initial,
  settings,
  requests,
}: {
  profile: Profile;
  settings: SettingOption[];
  /** ใบขอทั้งหมดของตัวเอง (ใหม่สุดก่อน) */
  requests: DeviceRequest[];
}) {
  const [profile, setProfile] = useServerState(initial);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileForm>(() => toForm(initial));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // อุปกรณ์ที่เปิดดูรายละเอียดเต็ม (หน้าต่าง)
  const [viewing, setViewing] = useState<ProfileDevice | null>(null);
  // การ์ดล่าง: อุปกรณ์ที่ถืออยู่ หรือใบขอที่เคยทำ
  const [tab, setTab] = useState<"devices" | "requests">("devices");

  const locations = optionValues(settings, "LOCATION");
  // สถานที่ทำงานที่ปิดโครงการแล้ว: ต้องเปลี่ยนก่อนจึงจะส่งใบขอ/แจ้งซ่อม/ขอขยายเวลาได้
  const locationClosed =
    !!profile.location && closedOptionValues(settings, "LOCATION").includes(profile.location);

  const field = (name: keyof ProfileForm) => ({
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [name]: e.target.value })),
  });

  const startEdit = () => {
    // สถานที่เดิมปิดโครงการแล้ว: ล้างไว้ให้เลือกสถานที่ที่ยังเปิดอยู่ใหม่
    setForm({ ...toForm(profile), location: locationClosed ? "" : profile.location ?? "" });
    setError(null);
    setEditing(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.first_name.trim() || !form.last_name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await updateProfile({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        location: nullIfBlank(form.location),
        phone: nullIfBlank(form.phone),
        email: nullIfBlank(form.email),
      });
      setProfile(saved);
      setEditing(false);
      // ให้ชื่อในเมนูมุมขวาบนเปลี่ยนตาม
      window.dispatchEvent(new Event(CURRENT_USER_CHANGED));
    } catch (err) {
      setError(errorMessage(err, "บันทึกข้อมูลไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  };

  const fullName = `${profile.first_name} ${profile.last_name}`;
  const borrowed = profile.devices.filter((d) => d.due_date).length;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)]">
      {/* ------------------------- การ์ดโปรไฟล์ (ซ้าย) ------------------------ */}
      <aside className="overflow-hidden rounded-2xl border border-border bg-card shadow-card lg:sticky lg:top-[92px]">
        <div className="h-24 bg-gradient-to-br from-primary/30 via-primary/10 to-emerald-400/10" />
        <div className="-mt-12 flex flex-col items-center px-6 pb-6 text-center">
          {profile.line_picture_url ? (
            // รูปโปรไฟล์จาก LINE (โดเมนภายนอก)
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.line_picture_url}
              alt=""
              className="h-24 w-24 rounded-full object-cover shadow-lg ring-4 ring-card"
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 text-4xl font-semibold text-white shadow-lg ring-4 ring-card">
              {profile.first_name.slice(0, 1)}
            </div>
          )}
          <h2 className="mt-4 text-lg font-semibold tracking-tight text-foreground">
            {fullName}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {profile.department ?? "ไม่ระบุแผนก"}
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 font-mono text-[11px] font-medium text-foreground">
              {profile.employee_code}
            </span>
            <StatusBadge
              label={EMPLOYEE_STATUS_LABEL[profile.status]}
              tone={EMPLOYEE_STATUS_BADGE[profile.status]}
            />
          </div>
        </div>

        {/* ตัวเลขสรุป */}
        <div className="grid grid-cols-2 divide-x divide-border border-y border-border">
          <Stat value={profile.devices.length} label="อุปกรณ์ที่ถืออยู่" />
          <Stat value={borrowed} label="กำลังยืม" />
        </div>

        {/* ช่องทางติดต่อ */}
        <ul className="space-y-3 px-6 py-5 text-sm">
          <ContactItem icon={PhoneIcon} value={profile.phone} href={profile.phone && `tel:${profile.phone}`} />
          <ContactItem icon={MailIcon} value={profile.email} href={profile.email && `mailto:${profile.email}`} />
          <ContactItem icon={MapPinIcon} value={profile.location} />
        </ul>

        {/* บัญชี LINE */}
        <div className="border-t border-border px-6 py-4">
          {profile.line_display_name ? (
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#06C755]/10 text-[#06A846]">
                <Link2Icon size={16} />
              </span>
              <div className="min-w-0 text-left">
                <p className="truncate text-sm font-medium text-foreground">
                  {profile.line_display_name}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  เชื่อมต่อ LINE แล้ว
                  {profile.line_linked_at && ` · ${profile.line_linked_at.slice(0, 10)}`}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">ยังไม่ได้เชื่อมต่อบัญชี LINE</p>
          )}
        </div>
      </aside>

      <div className="min-w-0 space-y-5">
        {/* --------------------------- ข้อมูลส่วนตัว --------------------------- */}
        <section className="rounded-2xl border border-border bg-card shadow-card">
          <SectionHeader
            title="ข้อมูลส่วนตัว"
            description={
              editing
                ? "แก้ไขข้อมูลแล้วกดบันทึก"
                : "ข้อมูลนี้ใช้ในใบขออุปกรณ์และการติดต่อจากฝ่าย IT"
            }
            action={
              !editing && (
                <button
                  type="button"
                  onClick={startEdit}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <PencilIcon size={14} />
                  แก้ไขข้อมูล
                </button>
              )
            }
          />

          {editing ? (
            <form onSubmit={handleSave} className="space-y-5 px-6 py-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="ชื่อจริง" required>
                  <TextInput required maxLength={100} {...field("first_name")} />
                </Field>
                <Field label="นามสกุล" required>
                  <TextInput required maxLength={100} {...field("last_name")} />
                </Field>
                <Field label="เบอร์โทร">
                  <TextInput
                    type="tel"
                    inputMode="tel"
                    maxLength={20}
                    placeholder="081-234-5678"
                    {...field("phone")}
                  />
                </Field>
                <Field label="อีเมล">
                  <TextInput
                    type="email"
                    maxLength={255}
                    placeholder="name@company.co.th"
                    {...field("email")}
                  />
                </Field>
                <Field label="สถานที่ทำงาน">
                  <SelectInput
                    {...field("location")}
                    required={locationClosed}
                    placeholder="- เลือกสถานที่ -"
                    options={withCurrent(locations, form.location)}
                  />
                </Field>
                {/* แผนกเป็นตัวกำหนดสิทธิ์ แก้เองไม่ได้ ต้องให้แผนก IT แก้ในหน้ารายชื่อพนักงาน */}
                <Field label="แผนก" hint="เปลี่ยนแผนกได้โดยติดต่อแผนก IT">
                  <TextInput value={profile.department ?? "-"} disabled readOnly />
                </Field>
              </div>

              <p className="flex items-center gap-1.5 rounded-lg bg-muted/50 px-3 py-2 text-[11px] text-muted-foreground">
                <LockIcon size={12} className="shrink-0" />
                รหัสพนักงาน แผนก สถานะ และบัญชี LINE แก้ไขได้เฉพาะฝ่าย IT
              </p>

              <FormError>{error}</FormError>

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  disabled={saving}
                  className="h-9 rounded-lg border border-border px-3.5 text-xs font-medium text-foreground hover:bg-muted"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving || !form.first_name.trim() || !form.last_name.trim()}
                  className="h-9 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? "กำลังบันทึก..." : "บันทึกการแก้ไข"}
                </button>
              </div>
            </form>
          ) : (
            <dl className="grid px-6 py-2 sm:grid-cols-2 sm:gap-x-8">
              <InfoItem icon={UserIcon} label="ชื่อ-นามสกุล" value={fullName} />
              <InfoItem icon={HashIcon} label="รหัสพนักงาน" value={profile.employee_code} locked />
              <InfoItem icon={PhoneIcon} label="เบอร์โทร" value={profile.phone} />
              <InfoItem icon={MailIcon} label="อีเมล" value={profile.email} />
              <InfoItem
                icon={MapPinIcon}
                label="สถานที่ทำงาน"
                value={
                  locationClosed ? (
                    <span className="block">
                      <span className="text-muted-foreground line-through">{profile.location}</span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                        <AlertTriangleIcon size={13} className="shrink-0" />
                        ปิดโครงการแล้ว กรุณาเปลี่ยนก่อนทำรายการ
                        <button
                          type="button"
                          onClick={startEdit}
                          className="ml-auto rounded-md bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-amber-600"
                        >
                          เปลี่ยน
                        </button>
                      </span>
                    </span>
                  ) : (
                    profile.location
                  )
                }
              />
              <InfoItem icon={BriefcaseIcon} label="แผนก" value={profile.department} locked />
            </dl>
          )}
        </section>

        {/* ------------- อุปกรณ์ที่ถืออยู่ / ใบขอที่เคยทำ (สลับแท็บในการ์ดเดียว) ------------- */}
        <section className="rounded-2xl border border-border bg-card shadow-card">
          <div className="border-b border-border px-6 pt-3">
            <div role="tablist" aria-label="อุปกรณ์และใบขอ" className="-mb-px flex gap-5">
              {(
                [
                  ["devices", "อุปกรณ์ที่ถืออยู่", profile.devices.length],
                  ["requests", "ใบขอที่เคยทำ", requests.length],
                ] as const
              ).map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`flex items-center border-b-2 py-2.5 text-sm font-semibold transition-colors ${
                    tab === key
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                  <span
                    className={`ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold ${
                      tab === key ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div role="tabpanel" className="px-6 py-5">
            <p className="mb-3 text-xs text-muted-foreground">
              {tab === "devices"
                ? "กดที่อุปกรณ์เพื่อดูรายละเอียดและรูป หากข้อมูลไม่ถูกต้องกรุณาติดต่อฝ่าย IT"
                : requestHistoryNote(requests)}
            </p>
            {tab === "devices" ? (
              <div className="space-y-2">
                {profile.devices.length === 0 ? (
                  <DetailEmpty>ยังไม่มีอุปกรณ์ที่ถืออยู่</DetailEmpty>
                ) : (
                  profile.devices.map((d) => (
                    <DeviceRow key={d.assignment_id} device={d} onOpen={() => setViewing(d)} />
                  ))
                )}
              </div>
            ) : (
              <RequestHistory requests={requests} />
            )}
          </div>
        </section>
      </div>

      {viewing && (
        <DeviceDetailDialog
          device={viewing}
          showSpecs={hasSpecs(settings, viewing.device_type)}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}

/* --------------------------------- ชิ้นส่วน -------------------------------- */

function SectionHeader({
  title,
  description,
  action,
}: {
  title: ReactNode;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border px-6 py-4">
      <div className="min-w-0">
        <h3 className="flex items-center text-sm font-semibold text-foreground">{title}</h3>
        {description && (
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="px-4 py-3 text-center">
      <p className="text-xl font-semibold tabular-nums text-foreground">{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  );
}

function ContactItem({
  icon: Icon,
  value,
  href,
}: {
  icon: ComponentType<IconProps>;
  value: string | null;
  href?: string | null;
}) {
  return (
    <li className="flex items-center gap-3">
      <Icon size={15} className="shrink-0 text-muted-foreground" />
      {!value ? (
        <span className="text-muted-foreground">-</span>
      ) : href ? (
        <a href={href} className="min-w-0 truncate text-foreground hover:text-primary hover:underline">
          {value}
        </a>
      ) : (
        <span className="min-w-0 truncate text-foreground">{value}</span>
      )}
    </li>
  );
}

function InfoItem({
  icon: Icon,
  label,
  value,
  locked,
}: {
  icon: ComponentType<IconProps>;
  label: string;
  value: ReactNode;
  /** แก้เองไม่ได้ (แสดงไอคอนกุญแจ) */
  locked?: boolean;
}) {
  return (
    <div className="flex gap-3 border-b border-border/70 py-3.5 last:border-b-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="flex items-center gap-1 text-[11px] text-muted-foreground">
          {label}
          {locked && <LockIcon size={10} aria-label="แก้ไขได้เฉพาะฝ่าย IT" />}
        </dt>
        <dd className="mt-0.5 break-words text-sm font-medium text-foreground">
          {value || <span className="font-normal text-muted-foreground">-</span>}
        </dd>
      </div>
    </div>
  );
}

// รายละเอียดอุปกรณ์ที่แสดง (ช่องว่างไม่แสดง)
const DEVICE_FIELDS: { key: keyof ProfileDevice; label: string }[] = [
  { key: "serial_number", label: "Serial Number" },
  { key: "teamview_id", label: "TeamViewer ID" },
  { key: "color", label: "สี" },
  { key: "cpu", label: "CPU" },
  { key: "ram", label: "RAM" },
  { key: "hdd", label: "HDD" },
  { key: "vga", label: "VGA" },
  { key: "monitor", label: "Monitor" },
  { key: "purchase_date", label: "วันที่ซื้อ" },
  { key: "warranty_expiry", label: "หมดประกัน" },
];

const deviceSubtitle = (d: ProfileDevice) =>
  [d.device_type, [d.brand, d.model].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(" · ");

/** แถวย่อ: ชื่อ ประเภท S/N วันที่เบิก กดเพื่อเปิดรายละเอียดเต็ม */
function DeviceRow({
  device: d,
  onOpen,
}: {
  device: ProfileDevice;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-xl border border-border px-4 py-3 text-left transition-colors hover:bg-muted/50"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground ring-1 ring-border">
        <LaptopIcon size={18} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-foreground">
          <span className="max-w-full truncate">{d.device_name}</span>
          <BorrowBadge dueDate={d.due_date} className="shrink-0" />
          <ReturnBadge device={d} className="shrink-0" />
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {[deviceSubtitle(d), d.serial_number && `S/N ${d.serial_number}`]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <span className="hidden shrink-0 items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex">
        <CalendarIcon size={13} />
        เบิกเมื่อ {d.assigned_at}
      </span>
      <ChevronRightIcon size={16} className="shrink-0 text-muted-foreground" />
    </button>
  );
}

/** หน้าต่างรายละเอียดเต็ม: สเปค หมายเหตุ และรูปทุกช่อง */
const SPEC_KEYS: (keyof ProfileDevice)[] = ["cpu", "ram", "hdd", "vga"];

function DeviceDetailDialog({
  device: d,
  showSpecs,
  onClose,
}: {
  device: ProfileDevice;
  /** ประเภทนี้มีช่องสเปค (ไม่มี = ไม่แสดง CPU/RAM/HDD/VGA ที่อาจค้างจากประเภทเดิม) */
  showSpecs: boolean;
  onClose: () => void;
}) {
  const picBySlot = new Map(d.pictures.map((p) => [p.slot_key, p]));
  const hasNotes = !!d.assignment_note || !!d.notes;

  return (
    <DetailDialog
      accent="cyan"
      avatar={<LaptopIcon size={26} />}
      title={d.device_name}
      subtitle={deviceSubtitle(d)}
      onClose={onClose}
      sections={[
        {
          title: "รายละเอียดอุปกรณ์",
          fields: [
            { label: "เบิกเมื่อ", value: d.assigned_at, icon: CalendarIcon },
            ...(d.due_date
              ? [
                  {
                    label: "กำหนดคืน (ยืม)",
                    value: (
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        {d.due_date}
                        <BorrowBadge dueDate={d.due_date} />
                      </span>
                    ),
                    icon: CalendarIcon,
                  },
                ]
              : []),
            ...(d.open_return_no
              ? [
                  {
                    label: "ใบขอคืน",
                    value: (
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        {d.open_return_no}
                        <ReturnBadge device={d} />
                      </span>
                    ),
                    icon: CalendarIcon,
                  },
                ]
              : []),
            ...DEVICE_FIELDS.filter((f) => d[f.key] && (showSpecs || !SPEC_KEYS.includes(f.key))).map((f) => ({
              label: f.label,
              value: String(d[f.key]),
            })),
          ],
        },
        ...(hasNotes
          ? [
              {
                title: "หมายเหตุ",
                content: (
                  <div className="space-y-2">
                    {d.assignment_note && (
                      <p className="text-sm text-muted-foreground">
                        <span className="font-medium text-foreground">
                          หมายเหตุการเบิก:
                        </span>{" "}
                        {d.assignment_note}
                      </p>
                    )}
                    {d.notes && <RichContent html={d.notes} />}
                  </div>
                ),
              },
            ]
          : []),
        {
          title: "รูปภาพ",
          content: (
            // รูปทุกช่อง กดเพื่อดูรูปขยายกลางจอ
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {PICTURE_SLOTS.map((slot) => {
                const pic = picBySlot.get(slot.key);
                return (
                  <figure key={slot.key} className="space-y-1.5">
                    {pic ? (
                      <ZoomableImage
                        src={fileUrl(pic.file_path)}
                        alt={slot.label}
                        className="rounded-lg border border-border bg-muted/40"
                        imgClassName="aspect-[4/3] w-full object-cover"
                      />
                    ) : (
                      <div className="flex aspect-[4/3] items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
                        ไม่มีรูป
                      </div>
                    )}
                    <figcaption className="truncate text-center text-[11px] text-muted-foreground">
                      {slot.label}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          ),
        },
      ]}
    />
  );
}
