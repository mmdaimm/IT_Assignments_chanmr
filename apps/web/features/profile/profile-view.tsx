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
  type ProfileDevice,
  type SettingOption,
} from "@/lib/api";
import {
  EMPLOYEE_STATUS_DOT,
  EMPLOYEE_STATUS_LABEL,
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
import { ReturnBadge } from "@/components/ui/return-badge";
import {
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
}: {
  profile: Profile;
  settings: SettingOption[];
}) {
  const [profile, setProfile] = useServerState(initial);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileForm>(() => toForm(initial));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // อุปกรณ์ที่เปิดดูรายละเอียดเต็ม (หน้าต่าง)
  const [viewing, setViewing] = useState<ProfileDevice | null>(null);

  const locations = optionValues(settings, "LOCATION");

  const field = (name: keyof ProfileForm) => ({
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [name]: e.target.value })),
  });

  const startEdit = () => {
    setForm(toForm(profile));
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

  return (
    <div className="space-y-5">
      {/* ---------------------------- หัวโปรไฟล์ ---------------------------- */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="h-20 bg-gradient-to-br from-indigo-500/25 via-indigo-500/10 to-transparent" />
        <div className="-mt-10 flex flex-wrap items-end gap-4 px-6 pb-5">
          {profile.line_picture_url ? (
            // รูปโปรไฟล์จาก LINE (โดเมนภายนอก)
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.line_picture_url}
              alt=""
              className="h-20 w-20 rounded-2xl object-cover shadow-lg ring-4 ring-card"
            />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 text-3xl font-semibold text-white shadow-lg ring-4 ring-card">
              {profile.first_name.slice(0, 1)}
            </div>
          )}
          <div className="min-w-0 flex-1 pb-1">
            <h2 className="truncate text-xl font-semibold tracking-tight text-foreground">
              {fullName}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>
                {[profile.employee_code, profile.department]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
                <span
                  className={`h-2 w-2 rounded-full ${EMPLOYEE_STATUS_DOT[profile.status].split(" ")[0]}`}
                />
                {EMPLOYEE_STATUS_LABEL[profile.status]}
              </span>
              {profile.line_display_name && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#06C755]/10 px-2.5 py-0.5 text-xs font-medium text-[#06A846]">
                  LINE · {profile.line_display_name}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------- ข้อมูลส่วนตัว --------------------------- */}
      <section className="rounded-2xl border border-border bg-card shadow-card">
        <div className="flex items-center justify-between gap-3 border-b border-border px-6 py-4">
          <h3 className="text-sm font-semibold text-foreground">ข้อมูลส่วนตัว</h3>
          {!editing && (
            <button
              type="button"
              onClick={startEdit}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <PencilIcon size={14} />
              แก้ไขข้อมูล
            </button>
          )}
        </div>

        {editing ? (
          <form onSubmit={handleSave} className="space-y-4 px-6 py-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="ชื่อจริง" required>
                <TextInput required maxLength={100} {...field("first_name")} />
              </Field>
              <Field label="นามสกุล" required>
                <TextInput required maxLength={100} {...field("last_name")} />
              </Field>
              {/* แผนกเป็นตัวกำหนดสิทธิ์ แก้เองไม่ได้ ต้องให้แผนก IT แก้ในหน้ารายชื่อพนักงาน */}
              <Field label="แผนก" hint="เปลี่ยนแผนกได้โดยติดต่อแผนก IT">
                <TextInput
                  value={profile.department ?? "-"}
                  disabled
                  readOnly
                />
              </Field>
              <Field label="สถานที่ทำงาน">
                <SelectInput
                  {...field("location")}
                  placeholder="- เลือกสถานที่ -"
                  options={withCurrent(locations, form.location)}
                />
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
            </div>

            {/* ช่องที่แก้เองไม่ได้ */}
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <LockIcon size={12} />
              รหัสพนักงาน สถานะ และบัญชี LINE แก้ไขได้เฉพาะทีม IT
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
                disabled={
                  saving || !form.first_name.trim() || !form.last_name.trim()
                }
                className="h-9 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกการแก้ไข"}
              </button>
            </div>
          </form>
        ) : (
          <dl className="grid gap-3 px-6 py-5 sm:grid-cols-2">
            <InfoItem
              icon={HashIcon}
              label="รหัสพนักงาน"
              value={profile.employee_code}
              locked
            />
            <InfoItem icon={UserIcon} label="ชื่อ-นามสกุล" value={fullName} />
            <InfoItem
              icon={BriefcaseIcon}
              label="แผนก"
              value={profile.department}
            />
            <InfoItem
              icon={MapPinIcon}
              label="สถานที่ทำงาน"
              value={profile.location}
            />
            <InfoItem icon={PhoneIcon} label="เบอร์โทร" value={profile.phone} />
            <InfoItem icon={MailIcon} label="อีเมล" value={profile.email} />
            <InfoItem
              icon={Link2Icon}
              label="บัญชี LINE"
              value={
                profile.line_display_name &&
                `${profile.line_display_name}${profile.line_linked_at ? ` (ผูกเมื่อ ${profile.line_linked_at.slice(0, 10)})` : ""}`
              }
              locked
            />
          </dl>
        )}
      </section>

      {/* ------------------------- อุปกรณ์ที่ถืออยู่ ------------------------- */}
      <section className="rounded-2xl border border-border bg-card shadow-card">
        <div className="border-b border-border px-6 py-4">
          <h3 className="text-sm font-semibold text-foreground">
            อุปกรณ์ที่ถืออยู่ ({profile.devices.length})
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            กดที่อุปกรณ์เพื่อดูรายละเอียดและรูป · ข้อมูลอุปกรณ์แก้ไขไม่ได้
            หากข้อมูลไม่ถูกต้องกรุณาติดต่อทีม IT
          </p>
        </div>
        <div className="space-y-2 px-6 py-5">
          {profile.devices.length === 0 ? (
            <DetailEmpty>ยังไม่มีอุปกรณ์ที่ถืออยู่</DetailEmpty>
          ) : (
            profile.devices.map((d) => (
              <DeviceRow
                key={d.assignment_id}
                device={d}
                onOpen={() => setViewing(d)}
              />
            ))
          )}
        </div>
      </section>

      {viewing && (
        <DeviceDetailDialog device={viewing} onClose={() => setViewing(null)} />
      )}
    </div>
  );
}

/* --------------------------------- ชิ้นส่วน -------------------------------- */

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
    <div className="flex gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3">
      <Icon size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <dt className="flex items-center gap-1 text-xs text-muted-foreground">
          {label}
          {locked && <LockIcon size={11} aria-label="แก้ไขได้เฉพาะทีม IT" />}
        </dt>
        <dd className="mt-0.5 break-words text-sm font-medium text-foreground">
          {value || (
            <span className="font-normal text-muted-foreground">-</span>
          )}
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
function DeviceDetailDialog({
  device: d,
  onClose,
}: {
  device: ProfileDevice;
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
            ...DEVICE_FIELDS.filter((f) => d[f.key]).map((f) => ({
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
