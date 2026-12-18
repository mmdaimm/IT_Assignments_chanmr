"use client";

import { useState, type ChangeEvent } from "react";
import {
  type Device,
  type DeviceAssignmentRow,
  type DevicePicture,
  type PictureSlot,
  PICTURE_SLOTS,
  fileNameOf,
  fileUrl,
  getAssignments,
  getDevicePictures,
  uploadDevicePictures,
  type SettingCategory,
  type SettingOption,
  getDeviceDisplayName,
  getDevices,
  createDevice,
  deleteDevice,
  updateDevice,
} from "@/lib/api";
import {
  ArchiveIcon,
  BriefcaseIcon,
  CalendarIcon,
  ChevronRightIcon,
  CpuIcon,
  HashIcon,
  LaptopIcon,
  LayersIcon,
  Link2Icon,
  MonitorIcon,
  PackageIcon,
  ShapesIcon,
  ShieldCheckIcon,
  UserIcon,
} from "../components/icons";
import {
  DetailDialog,
  DetailEmpty,
  RichContent,
} from "../components/detail-dialog";
import { RichTextEditor } from "../components/rich-text-editor";
import {
  ConfirmDialog,
  DialogSubject,
  StatusTransition,
} from "../components/confirm-dialog";
import {
  TableCardShell,
  FilterToolbarCard,
  RowActions,
  AttachmentUploadSlot,
} from "../components/management-views";
import {
  Field,
  FormError,
  SelectInput,
  TextInput,
} from "../components/form-fields";
import { useLoader, useServerState, useTableList } from "../components/hooks";
import {
  DEVICE_STATUS_DOT,
  DEVICE_STATUS_LABEL,
  DeviceForm,
  DEVICE_EMPTY_FORM,
  hasMonitor,
  hasSpecs,
  isSoftware,
  optionValues,
  withCurrent,
} from "@/lib/constants";
import { errorMessage, nullIfBlank as nz } from "@/lib/utils";

const toForm = (d: Device, settings: SettingOption[]): DeviceForm => ({
  // ใช้เฉพาะ SOFTWARE (ชื่อโปรแกรมที่เลือก) ประเภทอื่นตั้งชื่ออัตโนมัติตอนบันทึก
  device_name: isSoftware(settings, d.device_type) ? (d.device_name ?? "") : "",
  device_type: d.device_type,
  brand: d.brand ?? "",
  model: d.model ?? "",
  serial_number: d.serial_number ?? "",
  teamview_id: d.teamview_id ?? "",
  color: d.color ?? "",
  cpu: d.cpu ?? "",
  ram: d.ram ?? "",
  vga: d.vga ?? "",
  hdd: d.hdd ?? "",
  monitor: d.monitor ?? "",
  purchase_date: d.purchase_date ?? "",
  warranty_expiry: d.warranty_expiry ?? "",
  status: d.status, // ใช้ค่าจริง ไม่แปลง
  notes: d.notes ?? "",
});

// ชื่ออัตโนมัติจาก ยี่ห้อ/รุ่น/Serial/TeamViewer เมื่อไม่ได้กรอกชื่อเอง
const autoName = (f: DeviceForm) =>
  getDeviceDisplayName({
    device_type: f.device_type,
    brand: nz(f.brand),
    model: nz(f.model),
    serial_number: nz(f.serial_number),
    teamview_id: nz(f.teamview_id),
  });

// ประวัติการจับคู่ของอุปกรณ์ชิ้นเดียว เรียงจากล่าสุดไปเก่าสุด
const historyOf = (all: DeviceAssignmentRow[], deviceId: number) =>
  all
    .filter((a) => a.device_id === deviceId)
    .sort((a, b) => b.assigned_at.localeCompare(a.assigned_at) || b.id - a.id);

export function DevicesView({
  devices,
  settings,
  canManage,
}: {
  devices: Device[];
  settings: SettingOption[];
  /** แผนก IT เท่านั้น: แผนกอื่นไม่เห็นปุ่มเพิ่ม/แก้ไข/ลบ (ดูรายละเอียดได้อย่างเดียว) */
  canManage: boolean;
}) {
  // เริ่มจากข้อมูลที่โหลดมาจาก server แล้วโหลดใหม่จาก API หลังบันทึกทุกครั้ง
  const [list, setList] = useServerState(devices);
  const [reloadFailed, setReloadFailed] = useState(false);
  const table = useTableList(list, {
    searchText: (d) => [
      d.device_name,
      d.serial_number,
      d.brand,
      d.model,
      d.device_type,
      d.teamview_id,
    ],
    filter1: (d, type) => d.device_type === type,
    filter2: (d, status) => d.status === status,
    // ใหม่/เก่า ตามลำดับที่เพิ่มเข้าระบบ
    sortBy: (d) => [d.id],
  });

  // ใช้ข้อมูลล่าสุดจาก DB เป็นแหล่งเดียว ไม่ประกอบแถวเองในหน้า
  // ถ้าโหลดไม่ได้ ไม่ถือว่าการบันทึกล้มเหลว เพราะข้อมูลลง DB ไปแล้ว
  const reloadDevices = async () => {
    try {
      setList(await getDevices());
    } catch {
      setReloadFailed(true);
    }
  };

  // ดูรายละเอียด: รูป + ประวัติการจับคู่ โหลดพร้อมกัน
  const [viewing, setViewing] = useState<Device | null>(null);
  const [history, loadHistory] = useLoader<DeviceAssignmentRow[]>();
  const [viewPictures, loadViewPictures] = useLoader<DevicePicture[]>();
  const openView = (dev: Device) => {
    setViewing(dev);
    loadViewPictures(() => getDevicePictures(dev.id));
    loadHistory(async () => historyOf(await getAssignments(), dev.id));
  };

  // ฟอร์มเพิ่ม/แก้ไข
  const [formMode, setFormMode] = useState<"list" | "add" | "edit">("list");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<DeviceForm>(DEVICE_EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // รูปที่เลือกใหม่ในฟอร์ม (ยังไม่ได้อัปโหลด)
  const [newPictures, setNewPictures] = useState<
    Partial<Record<PictureSlot, File>>
  >({});
  // รูปที่บันทึกไว้แล้วของอุปกรณ์ที่กำลังแก้ไข
  const [savedPictures, loadSavedPictures, setSavedPictures] = useLoader<
    DevicePicture[]
  >([]);

  const field = (name: keyof DeviceForm) => ({
    value: form[name],
    onChange: (
      e: ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) => setForm((f) => ({ ...f, [name]: e.target.value })),
  });

  const isComputer = hasSpecs(settings, form.device_type);
  const showMonitor = hasMonitor(form.device_type);
  // ซอฟต์แวร์: ไม่มีช่องสี และไม่มีรูป 5 รูป
  const software = isSoftware(settings, form.device_type);
  // ตัวเลือก dropdown จากหน้า Setting + ค่าเดิมของอุปกรณ์ที่กำลังแก้ (ถ้าไม่อยู่ในรายการ)
  const options = (category: SettingCategory, current: string) =>
    withCurrent(optionValues(settings, category), current);

  const openAddForm = () => {
    setEditingId(null);
    setForm(DEVICE_EMPTY_FORM);
    setNewPictures({});
    setSavedPictures([]);
    setFormError(null);
    setFormMode("add");
  };

  const openEditForm = (d: Device) => {
    setEditingId(d.id);
    setForm(toForm(d, settings));
    setNewPictures({});
    setFormError(null);
    setFormMode("edit");
    loadSavedPictures(() => getDevicePictures(d.id));
  };

  // ชื่อไฟล์ที่แสดงในแต่ละช่อง: ไฟล์ที่เลือกใหม่ก่อน ถ้าไม่มีใช้ชื่อไฟล์เดิมที่บันทึกไว้
  const pictureFileName = (slot: PictureSlot) => {
    const picked = newPictures[slot];
    if (picked) return picked.name;
    if (!Array.isArray(savedPictures)) return undefined;
    const saved = savedPictures.find((p) => p.slot_key === slot);
    return saved ? fileNameOf(saved.file_path) : undefined;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.device_type) {
      setFormError("กรุณาเลือกประเภทอุปกรณ์");
      return;
    }
    if (software && !form.device_name) {
      setFormError("กรุณาเลือกชื่อโปรแกรม");
      return;
    }
    if (
      form.purchase_date &&
      form.warranty_expiry &&
      form.warranty_expiry < form.purchase_date
    ) {
      setFormError("วันหมดประกันต้องไม่ก่อนวันที่ซื้อ");
      return;
    }
    const editing = formMode === "edit" && editingId !== null;
    // เพิ่มอุปกรณ์ใหม่ต้องมีรูปครบทุกช่อง (แก้ไขไม่บังคับ เลือกเฉพาะช่องที่ต้องการเปลี่ยน)
    if (!editing && !software) {
      const missing = PICTURE_SLOTS.filter((s) => !newPictures[s.key]);
      if (missing.length > 0) {
        setFormError(
          `กรุณาเลือกรูปให้ครบ ${PICTURE_SLOTS.length} รูป (ยังขาด: ${missing
            .map((s) => s.label)
            .join(", ")})`,
        );
        return;
      }
    }
    setSaving(true);
    setFormError(null);
    const payload = {
      // ตั้งชื่อใหม่ทุกครั้งที่บันทึก ให้ตรงกับข้อมูลล่าสุดเสมอ
      // SOFTWARE ใช้ชื่อโปรแกรมที่เลือก ประเภทอื่นตั้งชื่อใหม่ทุกครั้ง ให้ตรงกับข้อมูลล่าสุดเสมอ
      device_name: software ? form.device_name : autoName(form),
      device_type: form.device_type,
      brand: software ? null : nz(form.brand),
      model: software ? null : nz(form.model),
      serial_number: nz(form.serial_number),
      teamview_id: nz(form.teamview_id),
      color: software ? null : nz(form.color),
      cpu: nz(form.cpu),
      ram: nz(form.ram),
      vga: nz(form.vga),
      hdd: nz(form.hdd),
      // ประเภทที่ไม่มีช่อง Monitor ไม่ต้องเก็บค่า (กันค่าค้างตอนเปลี่ยนประเภท)
      monitor: showMonitor ? nz(form.monitor) : null,
      purchase_date: nz(form.purchase_date),
      warranty_expiry: nz(form.warranty_expiry),
      // เพิ่มใหม่ = พร้อมใช้งานทันที (ไม่มีช่องเลือกสถานะในหน้าเพิ่ม)
      status: editing ? form.status : "AVAILABLE",
      notes: nz(form.notes),
    };
    let deviceId: number;
    try {
      if (editing) {
        await updateDevice(editingId, payload);
        deviceId = editingId;
      } else {
        deviceId = (await createDevice(payload)).id;
      }
    } catch (err) {
      setFormError(errorMessage(err, "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้"));
      setSaving(false);
      return;
    }

    if (!software && Object.keys(newPictures).length > 0) {
      try {
        await uploadDevicePictures(deviceId, newPictures);
      } catch (err) {
        // ข้อมูลอุปกรณ์บันทึกแล้ว: สลับเป็นโหมดแก้ไขของชิ้นนี้ กดบันทึกอีกครั้งเพื่ออัปโหลดรูปซ้ำ
        // (ไม่ให้กดแล้วสร้างอุปกรณ์ซ้ำ)
        setEditingId(deviceId);
        setFormMode("edit");
        setFormError(
          `บันทึกข้อมูลอุปกรณ์แล้ว แต่อัปโหลดรูปไม่สำเร็จ: ${errorMessage(
            err,
            "ไม่ทราบสาเหตุ",
          )} กรุณากดบันทึกอีกครั้ง`,
        );
        setSaving(false);
        await reloadDevices();
        return;
      }
    }
    // บันทึกสำเร็จแล้ว ออกจากฟอร์มทันที ป้องกันผู้ใช้กดบันทึกซ้ำจนได้อุปกรณ์ซ้ำ
    setSaving(false);
    setFormMode("list");
    if (!editing) table.resetPage();
    await reloadDevices();
  };

  // อุปกรณ์ที่ยังไม่ปลดระวาง: กดลบ = ปลดระวาง
  // อุปกรณ์ที่ปลดระวางแล้ว: กดลบ = ลบออกจาก DB (API ไม่ให้ลบถ้ามีประวัติการเบิก)
  const [deleting, setDeleting] = useState<Device | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const isHardDelete = deleting?.status === "RETIRED";
  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      if (isHardDelete) {
        await deleteDevice(deleting.id);
      } else {
        await updateDevice(deleting.id, { status: "RETIRED" });
      }
    } catch (err) {
      setDeleteError(errorMessage(err, "ดำเนินการไม่สำเร็จ"));
      setDeleteBusy(false);
      return;
    }
    setDeleteBusy(false);
    setDeleting(null);
    await reloadDevices();
  };

  const openDelete = (d: Device) => {
    setDeleteError(null);
    setDeleting(d);
  };
  const closeDelete = () => {
    if (!deleteBusy) setDeleting(null);
  };
  if (formMode !== "list") {
    return (
      <div className="space-y-4">
        <div>
          <button
            type="button"
            onClick={() => setFormMode("list")}
            className="inline-flex h-9 items-center rounded-lg bg-rose-500 px-4 text-xs font-medium text-white shadow-xs transition-colors hover:bg-rose-600"
          >
            กลับ
          </button>
        </div>
        <form
          onSubmit={handleSave}
          className="overflow-hidden rounded-xl border border-cyan-500/40 bg-card shadow-card"
        >
          <div className="bg-cyan-500 px-5 py-3 text-sm font-semibold text-white">
            {formMode === "edit" ? "แก้ไขข้อมูลอุปกรณ์" : "เพิ่มรายชื่ออุปกรณ์"}
          </div>
          <div className="space-y-5 p-5">
            <div className="border-b border-border pb-2 text-xs font-semibold text-foreground">
              &gt; ข้อมูลอุปกรณ์
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {/* ชื่อตั้งอัตโนมัติจากข้อมูลในฟอร์ม เปลี่ยนตามทันทีที่แก้ยี่ห้อ/รุ่น/Serial/TeamViewer */}
              {software ? (
                // SOFTWARE: เลือกชื่อโปรแกรมจากรายการในหน้า Setting (หมวด Software)
                <Field
                  label="ชื่อโปรแกรม"
                  required
                  hint={
                    optionValues(settings, "SOFTWARE").length === 0
                      ? "ยังไม่มีรายชื่อโปรแกรม เพิ่มได้ที่หน้าตั้งค่า หัวข้อ Software"
                      : undefined
                  }
                >
                  <SelectInput
                    required
                    {...field("device_name")}
                    placeholder="- เลือกโปรแกรม -"
                    options={options("SOFTWARE", form.device_name)}
                  />
                </Field>
              ) : (
                <Field label="ชื่ออุปกรณ์ (ตั้งอัตโนมัติ)">
                  <TextInput
                    readOnly
                    value={form.device_type ? autoName(form) : ""}
                    placeholder="เลือกประเภทแล้วกรอกยี่ห้อ+รุ่น หรือ Serial"
                    className="bg-muted/40"
                  />
                </Field>
              )}
              <Field label="ประเภท" required>
                <SelectInput
                  required
                  {...field("device_type")}
                  placeholder="- ประเภท -"
                  options={options("DEVICE_TYPE", form.device_type)}
                />
              </Field>
              {/* ซอฟต์แวร์ไม่มียี่ห้อ/รุ่น (ชื่อโปรแกรมเลือกจากหน้าตั้งค่าแทน) */}
              {!software && (
                <>
                  <Field label="ยี่ห้อ">
                    <TextInput
                      {...field("brand")}
                      placeholder="ex. ยี่ห้อ dell, ยี่ห้อ hp"
                    />
                  </Field>
                  <Field label="รุ่น">
                    <TextInput
                      {...field("model")}
                      placeholder="ex. รุ่น S2318H"
                    />
                  </Field>
                </>
              )}
              <Field
                label="Serial Number / Service Tag ของอุปกรณ์"
                hint="สามารถดูรหัสได้ที่ตัวอุปกรณ์ด้านบน หรือด้านข้างของอุปกรณ์"
              >
                <TextInput
                  {...field("serial_number")}
                  placeholder="ex. CN-0D5428-72201-467-6F9S"
                />
              </Field>
              {!software && (
                <Field label="สี">
                  <TextInput {...field("color")} placeholder="ex. ดำ แดง ขาว" />
                </Field>
              )}
              {isComputer && (
                <>
                  <Field label="CPU">
                    <SelectInput
                      {...field("cpu")}
                      placeholder="- CPU -"
                      options={options("CPU", form.cpu)}
                    />
                  </Field>
                  <Field label="RAM">
                    <SelectInput
                      {...field("ram")}
                      placeholder="- RAM -"
                      options={options("RAM", form.ram)}
                    />
                  </Field>
                  <Field label="VGA">
                    <SelectInput
                      {...field("vga")}
                      placeholder="- VGA -"
                      options={options("VGA", form.vga)}
                    />
                  </Field>
                  <Field label="HARDDISK">
                    <SelectInput
                      {...field("hdd")}
                      placeholder="- Harddisk -"
                      options={options("HDD", form.hdd)}
                    />
                  </Field>
                  <Field label="TEAM VIEWER">
                    <TextInput
                      {...field("teamview_id")}
                      placeholder="ex. 1212221111"
                    />
                  </Field>
                </>
              )}
            </div>
            {/* Monitor: เฉพาะ Monitor, Notebook, Notebook Owner, Computer Set (hasMonitor) */}
            {showMonitor && (
              <Field label="Monitor">
                <SelectInput
                  {...field("monitor")}
                  placeholder="- Monitor -"
                  options={options("MONITOR", form.monitor)}
                />
              </Field>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="วันที่ซื้อ">
                <TextInput type="date" {...field("purchase_date")} />
              </Field>
              <Field label="วันหมดประกัน">
                <TextInput
                  type="date"
                  {...field("warranty_expiry")}
                  min={form.purchase_date || undefined}
                />
              </Field>
            </div>
            {/* สถานะ: เฉพาะตอนแก้ไข อุปกรณ์ใหม่เป็น "พร้อมใช้งาน" เสมอ */}
            {editingId !== null && (
              <div className="flex flex-wrap items-center gap-6 pt-1">
                <span className="text-xs font-semibold text-foreground">
                  สถานะ
                </span>
                {(["AVAILABLE", "REPAIR", "RETIRED"] as const).map((s) => (
                  <label
                    key={s}
                    className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold"
                  >
                    <input
                      type="radio"
                      name="device-status"
                      checked={form.status === s}
                      onChange={() => setForm((f) => ({ ...f, status: s }))}
                      className="h-4 w-4"
                    />
                    <span>{DEVICE_STATUS_LABEL[s]}</span>
                  </label>
                ))}
              </div>
            )}

            {/* รายละเอียดเพิ่มเติม */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-foreground">
                รายละเอียดเพิ่มเติม
              </label>
              {/* เก็บลง notes เป็น HTML ถ้าจะแสดงที่อื่นต้อง sanitize ก่อน render */}
              <RichTextEditor
                value={form.notes}
                onChange={(html) => setForm((f) => ({ ...f, notes: html }))}
              />
            </div>

            {/* รูปภาพประกอบ 5 ช่อง: หน้าแก้ไขแสดงแค่ชื่อไฟล์เดิม เลือกไฟล์ใหม่เพื่อแทนที่ (ซอฟต์แวร์ไม่มีรูป) */}
            {!software && (
              <>
                {savedPictures === null && (
                  <p className="text-xs text-muted-foreground">
                    กำลังโหลดรายชื่อรูป...
                  </p>
                )}
                {savedPictures === "error" && (
                  <p className="text-xs text-rose-500">
                    โหลดรายชื่อรูปเดิมไม่สำเร็จ (ยังเลือกไฟล์ใหม่เพื่อแทนที่ได้)
                  </p>
                )}
                <div className="grid gap-4 pt-1 md:grid-cols-2">
                  {PICTURE_SLOTS.map((slot) => (
                    <AttachmentUploadSlot
                      key={slot.key}
                      label={slot.label}
                      required={formMode === "add"}
                      fileName={pictureFileName(slot.key)}
                      onSelectFile={(file) =>
                        setNewPictures((prev) => ({
                          ...prev,
                          [slot.key]: file,
                        }))
                      }
                      // ล้างได้เฉพาะไฟล์ที่เพิ่งเลือก (กลับไปใช้รูปเดิม) รูปที่บันทึกแล้วลบไม่ได้
                      onClearFile={
                        newPictures[slot.key]
                          ? () =>
                              setNewPictures((prev) => {
                                const next = { ...prev };
                                delete next[slot.key];
                                return next;
                              })
                          : undefined
                      }
                    />
                  ))}
                </div>
              </>
            )}
            <FormError>{formError}</FormError>

            {/* Bottom Actions */}
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                onClick={() => setFormMode("list")}
                className="inline-flex h-9 items-center rounded-lg bg-rose-500 px-4 text-xs font-medium text-white transition-colors hover:bg-rose-600"
              >
                กลับ
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sky-500 px-5 text-xs font-medium text-white transition-colors hover:bg-sky-600 disabled:opacity-60"
              >
                <span>{saving ? "กำลังบันทึก..." : "บันทึก"}</span>
                <ChevronRightIcon size={14} />
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }
  return (
    <>
      <FilterToolbarCard
        {...table.toolbar}
        queryPlaceholder="ค้นหา Serial, ชื่ออุปกรณ์ หรือ ยี่ห้อ"
        filter1DefaultLabel="- ประเภท -"
        filter1Options={optionValues(settings, "DEVICE_TYPE").map((t) => ({
          value: t,
          label: t,
        }))}
        filter2DefaultLabel="- สถานะอุปกรณ์ -"
        filter2Options={(
          Object.keys(DEVICE_STATUS_LABEL) as Device["status"][]
        ).map((s) => ({
          value: s,
          label: DEVICE_STATUS_LABEL[s],
        }))}
        onOpenAdd={canManage ? openAddForm : undefined}
      />

      <TableCardShell {...table.table}>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-foreground">
              <th className="w-16 px-4 py-3 text-center">No.</th>
              <th className="px-4 py-3">ชื่ออุปกรณ์</th>
              <th className="w-36 px-4 py-3">ประเภท</th>
              <th className="w-36 px-4 py-3">ยี่ห้อ / รุ่น</th>
              <th className="w-28 px-4 py-3 text-center">สถานะ</th>
              <th className="w-32 px-4 py-3 text-center">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70 text-[13px]">
            {table.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-xs text-muted-foreground"
                >
                  ไม่พบข้อมูลอุปกรณ์ที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              table.rows.map((item, idx) => {
                const displayName = item.device_name;
                return (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-muted/35"
                  >
                    <td className="px-4 py-3 text-center text-muted-foreground">
                      {table.rowNumber(idx)}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {displayName}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {item.device_type}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {[item.brand, item.model].filter(Boolean).join(" ") ||
                        "-"}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        title={DEVICE_STATUS_LABEL[item.status]}
                        className={`inline-block h-3.5 w-3.5 rounded-full ring-4 ${
                          DEVICE_STATUS_DOT[item.status]
                        }`}
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <RowActions
                        label={displayName}
                        onView={() => openView(item)}
                        onEdit={
                          canManage ? () => openEditForm(item) : undefined
                        }
                        onDelete={
                          canManage ? () => openDelete(item) : undefined
                        }
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </TableCardShell>
      {viewing && (
        <DetailDialog
          accent="cyan"
          avatar={
            hasSpecs(settings, viewing.device_type) ? (
              <LaptopIcon size={28} />
            ) : (
              <MonitorIcon size={28} />
            )
          }
          title={viewing.device_name}
          subtitle={[
            viewing.device_type,
            [viewing.brand, viewing.model].filter(Boolean).join(" "),
          ]
            .filter(Boolean)
            .join(" · ")}
          status={{
            label: DEVICE_STATUS_LABEL[viewing.status],
            dot: DEVICE_STATUS_DOT[viewing.status],
          }}
          sections={[
            {
              title: "ข้อมูลอุปกรณ์",
              fields: [
                {
                  label: "ประเภท",
                  value: viewing.device_type,
                  icon: LaptopIcon,
                },
                ...(isSoftware(settings, viewing.device_type)
                  ? []
                  : [
                      {
                        label: "ยี่ห้อ / รุ่น",
                        value: [viewing.brand, viewing.model]
                          .filter(Boolean)
                          .join(" "),
                        icon: BriefcaseIcon,
                      },
                    ]),
                {
                  label: "Serial Number / Service Tag",
                  value: viewing.serial_number && (
                    <span className="font-mono">{viewing.serial_number}</span>
                  ),
                  icon: HashIcon,
                },
                ...(isSoftware(settings, viewing.device_type)
                  ? []
                  : [{ label: "สี", value: viewing.color, icon: ShapesIcon }]),
                ...(viewing.teamview_id
                  ? [
                      {
                        label: "TeamViewer ID",
                        value: (
                          <span className="font-mono">
                            {viewing.teamview_id}
                          </span>
                        ),
                        icon: Link2Icon,
                      },
                    ]
                  : []),
              ],
            },
            // แสดงสเปคเมื่อเป็นประเภทที่ "มีสเปคคอม" หรือมีค่าสเปคบันทึกไว้
            ...(hasSpecs(settings, viewing.device_type) ||
            viewing.cpu ||
            viewing.ram ||
            viewing.hdd ||
            viewing.vga
              ? [
                  {
                    title: "สเปคเครื่อง",
                    fields: [
                      { label: "CPU", value: viewing.cpu, icon: CpuIcon },
                      { label: "RAM", value: viewing.ram, icon: LayersIcon },
                      {
                        label: "Harddisk",
                        value: viewing.hdd,
                        icon: PackageIcon,
                      },
                      { label: "VGA", value: viewing.vga, icon: MonitorIcon },
                      // Monitor แสดงเฉพาะประเภทที่มีจอ (หรือข้อมูลเก่าที่บันทึกไว้แล้ว)
                      ...(hasMonitor(viewing.device_type) || viewing.monitor
                        ? [
                            {
                              label: "Monitor",
                              value: viewing.monitor,
                              icon: MonitorIcon,
                              wide: true,
                            },
                          ]
                        : []),
                    ],
                  },
                ]
              : hasMonitor(viewing.device_type) || viewing.monitor
                ? [
                    {
                      title: "หน้าจอ",
                      fields: [
                        {
                          label: "Monitor",
                          value: viewing.monitor,
                          icon: MonitorIcon,
                          wide: true,
                        },
                      ],
                    },
                  ]
                : []),
            ...(viewing.purchase_date || viewing.warranty_expiry
              ? [
                  {
                    title: "การซื้อและประกัน",
                    fields: [
                      {
                        label: "วันที่ซื้อ",
                        value: viewing.purchase_date,
                        icon: CalendarIcon,
                      },
                      {
                        label: "หมดประกัน",
                        icon: ShieldCheckIcon,
                        value: viewing.warranty_expiry && (
                          <span className="inline-flex items-center gap-2">
                            {viewing.warranty_expiry}
                            {viewing.warranty_expiry <
                              new Date().toLocaleDateString("en-CA") && (
                              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-2xs font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                                หมดประกันแล้ว
                              </span>
                            )}
                          </span>
                        ),
                      },
                    ],
                  },
                ]
              : []),
            ...(viewing.notes
              ? [
                  {
                    title: "รายละเอียดเพิ่มเติม",
                    content: <RichContent html={viewing.notes} />,
                  },
                ]
              : []),
            // ซอฟต์แวร์ไม่มีรูป ไม่แสดงหัวข้อรูปภาพ
            ...(isSoftware(settings, viewing.device_type)
              ? []
              : [
                  {
                    title: "รูปภาพ",
                    content:
                      viewPictures === null ? (
                        <DetailEmpty>กำลังโหลด...</DetailEmpty>
                      ) : viewPictures === "error" ? (
                        <DetailEmpty>โหลดรูปภาพไม่สำเร็จ</DetailEmpty>
                      ) : (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                          {PICTURE_SLOTS.map((slot) => {
                            const pic = viewPictures.find(
                              (p) => p.slot_key === slot.key,
                            );
                            return (
                              <figure key={slot.key} className="space-y-1.5">
                                {pic ? (
                                  // กดเพื่อเปิดรูปขนาดเต็มในแท็บใหม่
                                  <a
                                    href={fileUrl(pic.file_path)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block overflow-hidden rounded-xl border border-border bg-muted/40 transition-opacity hover:opacity-90"
                                  >
                                    {/* รูปมาจาก API (ผ่าน /api ต้องส่ง cookie log in) จึงใช้ img ธรรมดาแทน next/image */}
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={fileUrl(pic.file_path)}
                                      alt={slot.label}
                                      loading="lazy"
                                      className="aspect-[4/3] w-full object-cover"
                                    />
                                  </a>
                                ) : (
                                  <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
                                    ไม่มีรูป
                                  </div>
                                )}
                                <figcaption className="text-center text-xs text-muted-foreground">
                                  {slot.label}
                                </figcaption>
                              </figure>
                            );
                          })}
                        </div>
                      ),
                  },
                ]),
            {
              title: `ประวัติการจับคู่${Array.isArray(history) ? ` (${history.length})` : ""}`,
              content:
                history === null ? (
                  <DetailEmpty>กำลังโหลด...</DetailEmpty>
                ) : history === "error" ? (
                  <DetailEmpty>โหลดประวัติการจับคู่ไม่สำเร็จ</DetailEmpty>
                ) : history.length === 0 ? (
                  <DetailEmpty>ยังไม่เคยจับคู่กับพนักงาน</DetailEmpty>
                ) : (
                  <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                    {history.map((a) => {
                      const inUse = a.returned_at === null;
                      return (
                        <li
                          key={a.id}
                          className="flex items-center gap-3 bg-muted/40 px-4 py-3"
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card text-muted-foreground ring-1 ring-border">
                            <UserIcon size={16} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground">
                              {a.first_name} {a.last_name}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {[a.employee_code, a.department]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                          <div className="shrink-0 text-right text-xs text-muted-foreground">
                            <p>เบิก {a.assigned_at}</p>
                            {inUse ? (
                              <p className="font-medium text-emerald-600 dark:text-emerald-400">
                                กำลังใช้งาน
                              </p>
                            ) : (
                              <p>คืน {a.returned_at}</p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ),
            },
          ]}
          onClose={() => setViewing(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          tone={isHardDelete ? "danger" : "warning"}
          icon={isHardDelete ? undefined : ArchiveIcon}
          title={isHardDelete ? "ลบอุปกรณ์ออกจากระบบถาวร?" : "ปลดระวางอุปกรณ์นี้?"}
          description={
            isHardDelete
              ? "ลบแล้วกู้คืนไม่ได้ ลบได้เฉพาะอุปกรณ์ที่ไม่เคยมีประวัติการเบิก"
              : "อุปกรณ์จะไม่สามารถเบิกใช้งานได้อีก จนกว่าจะเปลี่ยนสถานะกลับ"
          }
          subject={
            <>
              <DialogSubject
                badge={deleting.device_type.slice(0, 2)}
                title={deleting.device_name}
                subtitle={[
                  deleting.device_type,
                  [deleting.brand, deleting.model].filter(Boolean).join(" "),
                  deleting.serial_number,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
              {!isHardDelete && (
                <StatusTransition
                  from={{
                    label: DEVICE_STATUS_LABEL[deleting.status],
                    dot: DEVICE_STATUS_DOT[deleting.status],
                  }}
                  to={{
                    label: DEVICE_STATUS_LABEL.RETIRED,
                    dot: DEVICE_STATUS_DOT.RETIRED,
                  }}
                />
              )}
            </>
          }
          note={
            isHardDelete
              ? undefined
              : "หากมีพนักงานถืออุปกรณ์นี้อยู่ ระบบจะบันทึกคืนให้อัตโนมัติ"
          }
          error={deleteError}
          busy={deleteBusy}
          confirmLabel={isHardDelete ? "ลบถาวร" : "ปลดระวาง"}
          onConfirm={handleDelete}
          onClose={closeDelete}
        />
      )}
      {reloadFailed && (
        <ConfirmDialog
          tone="warning"
          title="บันทึกสำเร็จ แต่โหลดรายการไม่ได้"
          description="ข้อมูลถูกบันทึกแล้ว แต่ดึงรายการล่าสุดจากเซิร์ฟเวอร์ไม่สำเร็จ กรุณารีเฟรชหน้าเพื่อดูข้อมูลล่าสุด"
          cancelLabel="ปิด"
          confirmLabel="รีเฟรชหน้า"
          onConfirm={() => window.location.reload()}
          onClose={() => setReloadFailed(false)}
        />
      )}
    </>
  );
}
