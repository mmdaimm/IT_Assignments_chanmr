"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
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
  PencilIcon,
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
  DEVICE_STATUS_DOT,
  DEVICE_STATUS_LABEL,
  DeviceForm,
  DEVICE_EMPTY_FORM,
  hasMonitor,
  hasSpecs,
  optionValues,
  withCurrent,
} from "@/lib/constants";

const toForm = (d: Device): DeviceForm => ({
  device_name: d.device_name,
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

const nz = (v: string) => v.trim() || null;

export function DevicesView({
  devices,
  settings,
}: {
  devices: Device[];
  settings: SettingOption[];
}) {
  const router = useRouter();
  const [fetchedDevices, setFetchedDevices] = useState<Device[] | null>(null);
  const [formMode, setFormMode] = useState<"list" | "add" | "edit">("list");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<DeviceForm>(DEVICE_EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Device | null>(null);
  // ประวัติการจับคู่ของอุปกรณ์ที่กำลังดู (ใหม่ไปเก่า): null = กำลังโหลด
  const [history, setHistory] = useState<DeviceAssignmentRow[] | "error" | null>(
    null,
  );
  // กันผลของอุปกรณ์ก่อนหน้ามาทับ ถ้าผู้ใช้ปิดแล้วเปิดดูชิ้นอื่นเร็ว ๆ
  const viewRequest = useRef(0);
  // รูปของอุปกรณ์ที่กำลังดู: null = กำลังโหลด
  const [viewPictures, setViewPictures] = useState<
    DevicePicture[] | "error" | null
  >(null);
  const openView = async (dev: Device) => {
    const req = ++viewRequest.current;
    setViewing(dev);
    setHistory(null);
    setViewPictures(null);
    // โหลดรูปพร้อมกับประวัติ ไม่ต้องรอกัน
    getDevicePictures(dev.id)
      .then((pics) => {
        if (req === viewRequest.current) setViewPictures(pics);
      })
      .catch(() => {
        if (req === viewRequest.current) setViewPictures("error");
      });
    try {
      const all = await getAssignments();
      const rows = all
        .filter((a) => a.device_id === dev.id)
        .sort(
          (a, b) =>
            b.assigned_at.localeCompare(a.assigned_at) || b.id - a.id,
        );
      if (req === viewRequest.current) setHistory(rows);
    } catch {
      if (req === viewRequest.current) setHistory("error");
    }
  };
  const [deleting, setDeleting] = useState<Device | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [reloadFailed, setReloadFailed] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // รูปที่เลือกใหม่ในฟอร์ม (ยังไม่ได้อัปโหลด)
  const [newPictures, setNewPictures] = useState<
    Partial<Record<PictureSlot, File>>
  >({});
  // รูปที่บันทึกไว้แล้วของอุปกรณ์ที่กำลังแก้ไข: null = กำลังโหลด
  const [savedPictures, setSavedPictures] = useState<
    DevicePicture[] | "error" | null
  >([]);
  const formRequest = useRef(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [toolbarQuery, setToolbarQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [applied, setApplied] = useState({
    query: "",
    type: "all",
    status: "all",
  });
  const listDevices = fetchedDevices ?? devices ?? [];
  const [quickSearch, setQuickSearch] = useState("");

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
  // ตัวเลือก dropdown จากหน้า Setting + ค่าเดิมของอุปกรณ์ที่กำลังแก้ (ถ้าไม่อยู่ในรายการ)
  const options = (category: SettingCategory, current: string) =>
    withCurrent(optionValues(settings, category), current);

  const filtered = useMemo(() => {
    const qs = [applied.query, quickSearch]
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    return listDevices.filter((d) => {
      if (applied.type !== "all" && d.device_type !== applied.type)
        return false;
      if (applied.status !== "all" && d.status !== applied.status) return false;
      const text = [
        d.device_name,
        d.serial_number,
        d.brand,
        d.model,
        d.device_type,
        d.teamview_id,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return qs.every((q) => text.includes(q));
    });
  }, [listDevices, applied, quickSearch]);

  const [pageSize, setPageSize] = useState(10);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  const openAddForm = () => {
    ++formRequest.current;
    setEditingId(null);
    setForm(DEVICE_EMPTY_FORM);
    setNewPictures({});
    setSavedPictures([]);
    setFormError(null);
    setFormMode("add");
  };

  const openEditForm = async (d: Device) => {
    const req = ++formRequest.current;
    setEditingId(d.id);
    setForm(toForm(d));
    setNewPictures({});
    setSavedPictures(null);
    setFormError(null);
    setFormMode("edit");
    try {
      const pics = await getDevicePictures(d.id);
      if (req === formRequest.current) setSavedPictures(pics);
    } catch {
      if (req === formRequest.current) setSavedPictures("error");
    }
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
    if (!editing) {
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
    const finalDeviceName =
      form.device_name.trim() ||
      getDeviceDisplayName({
        device_type: form.device_type as Device['device_type'],
        brand: nz(form.brand),
        model: nz(form.model),
        serial_number: nz(form.serial_number),
        teamview_id: nz(form.teamview_id),
      });
    setSaving(true);
    setFormError(null);
    const payload = {
      device_name: finalDeviceName,
      device_type: form.device_type,
      brand: nz(form.brand),
      model: nz(form.model),
      serial_number: nz(form.serial_number),
      teamview_id: nz(form.teamview_id),
      color: nz(form.color),
      cpu: nz(form.cpu),
      ram: nz(form.ram),
      vga: nz(form.vga),
      hdd: nz(form.hdd),
      // ประเภทที่ไม่มีช่อง Monitor ไม่ต้องเก็บค่า (กันค่าค้างตอนเปลี่ยนประเภท)
      monitor: showMonitor ? nz(form.monitor) : null,
      purchase_date: nz(form.purchase_date),
      warranty_expiry: nz(form.warranty_expiry),
      status: form.status,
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
      setFormError(
        err instanceof Error ? err.message : "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้",
      );
      setSaving(false);
      return;
    }

    if (Object.keys(newPictures).length > 0) {
      try {
        await uploadDevicePictures(deviceId, newPictures);
      } catch (err) {
        // ข้อมูลอุปกรณ์บันทึกแล้ว: สลับเป็นโหมดแก้ไขของชิ้นนี้ กดบันทึกอีกครั้งเพื่ออัปโหลดรูปซ้ำ
        // (ไม่ให้กดแล้วสร้างอุปกรณ์ซ้ำ)
        setEditingId(deviceId);
        setFormMode("edit");
        setFormError(
          `บันทึกข้อมูลอุปกรณ์แล้ว แต่อัปโหลดรูปไม่สำเร็จ: ${
            err instanceof Error ? err.message : "ไม่ทราบสาเหตุ"
          } กรุณากดบันทึกอีกครั้ง`,
        );
        setSaving(false);
        await reloadDevices();
        return;
      }
    }
    // บันทึกสำเร็จแล้ว ออกจากฟอร์มทันที ป้องกันผู้ใช้กดบันทึกซ้ำจนได้อุปกรณ์ซ้ำ
    setSaving(false);
    setFormMode("list");
    if (!editing) setCurrentPage(1);
    await reloadDevices();
  };

  // ใช้ข้อมูลล่าสุดจาก DB เป็นแหล่งเดียว ไม่ประกอบแถวเองในหน้า
  // ถ้าโหลดไม่ได้ ไม่ถือว่าการบันทึกล้มเหลว เพราะข้อมูลลง DB ไปแล้ว
  const reloadDevices = async () => {
    try {
      setFetchedDevices(await getDevices());
    } catch {
      setReloadFailed(true);
    }
  };

  // อุปกรณ์ที่ยังไม่ปลดระวาง: กดลบ = ปลดระวาง
  // อุปกรณ์ที่ปลดระวางแล้ว: กดลบ = ลบออกจาก DB (API ไม่ให้ลบถ้ามีประวัติการเบิก)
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
      setDeleteError(err instanceof Error ? err.message : "ดำเนินการไม่สำเร็จ");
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
              {/* ชื่ออุปกรณ์ */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  ชื่ออุปกรณ์
                </label>
                <input
                  readOnly
                  required
                  type="text"
                  {...field('device_name')}
                  placeholder={
                    form.device_type
                      ? `อัตโนมัติ: ${getDeviceDisplayName({
                          device_type: form.device_type as Device['device_type'],
                          brand: nz(form.brand),
                          model: nz(form.model),
                          serial_number: nz(form.serial_number),
                          teamview_id: nz(form.teamview_id),
                        })}`
                      : 'ex. หน้าจอคอม, เลข Serial หรือ TeamViewer ID'
                  }
                  className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none focus:border-cyan-500"
                />
              </div>
              {/* ประเภท */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  ประเภท
                </label>
                <select
                  required
                  {...field("device_type")}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none focus:border-cyan-500"
                >
                  <option value="">- ประเภท -</option>
                  {options("DEVICE_TYPE", form.device_type).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              {/* ยี่ห้อ */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  ยี่ห้อ
                </label>
                <input
                  type="text"
                  {...field("brand")}
                  placeholder="ex. ยี่ห้อ dell, ยี่ห้อ hp"
                  className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none focus:border-cyan-500"
                />
              </div>

              {/* รุ่น */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  รุ่น
                </label>
                <input
                  type="text"
                  {...field("model")}
                  placeholder="ex. รุ่น S2318H"
                  className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none focus:border-cyan-500"
                />
              </div>

              {/* Serial Number / Service Tag */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  Serial Number / Service Tag ของอุปกรณ์{" "}
                </label>
                <input
                  type="text"
                  {...field("serial_number")}
                  placeholder="ex. CN-0D5428-72201-467-6F9S"
                  className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none focus:border-cyan-500"
                />
                <p className="mt-1 inline-block rounded bg-rose-50 px-2 py-0.5 text-[11px] text-rose-500 dark:bg-rose-500/10">
                  สามารถดูรหัสได้ที่ตัวอุปกรณ์ด้านบน หรือด้านข้างของอุปกรณ์
                </p>
              </div>

              {/* สี */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  สี
                </label>
                <input
                  type="text"
                  {...field("color")}
                  placeholder="ex. ดำ แดง ขาว"
                  className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none focus:border-cyan-500"
                />
              </div>
              {isComputer && (
                <>
                  {/* CPU */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">
                      CPU
                    </label>
                    <select
                      {...field("cpu")}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    >
                      <option value="">- CPU -</option>
                      {options("CPU", form.cpu).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* RAM */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">
                      RAM
                    </label>
                    <select
                      {...field("ram")}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    >
                      <option value="">- RAM -</option>
                      {options("RAM", form.ram).map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* VGA */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">
                      VGA
                    </label>
                    <select
                      {...field("vga")}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    >
                      <option value="">- VGA -</option>
                      {options("VGA", form.vga).map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* HARDDISK */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">
                      HARDDISK
                    </label>
                    <select
                      {...field("hdd")}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    >
                      <option value="">- Harddisk -</option>
                      {options("HDD", form.hdd).map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* TEAM VIEWER */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">
                      TEAM VIEWER
                    </label>
                    <input
                      type="text"
                      {...field("teamview_id")}
                      placeholder="ex. 1212221111"
                      className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    />
                  </div>
                </>
              )}
            </div>
            {/* Monitor: เฉพาะ MONITOR, LAPTOP, DESKTOP SET */}
            {showMonitor && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  Monitor
                </label>
                <select
                  {...field("monitor")}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none focus:border-cyan-500"
                >
                  <option value="">- Monitor -</option>
                  {options("MONITOR", form.monitor).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {/* วันที่ซื้อ / หมดประกัน */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  วันที่ซื้อ
                </label>
                <input
                  type="date"
                  {...field("purchase_date")}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  วันหมดประกัน
                </label>
                <input
                  type="date"
                  {...field("warranty_expiry")}
                  min={form.purchase_date || undefined}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none focus:border-cyan-500"
                />
              </div>
            </div>
            {/* สถานะ */}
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

            {/* รูปภาพประกอบ 5 ช่อง: หน้าแก้ไขแสดงแค่ชื่อไฟล์เดิม เลือกไฟล์ใหม่เพื่อแทนที่ */}
            {savedPictures === null && (
              <p className="text-xs text-muted-foreground">กำลังโหลดรายชื่อรูป...</p>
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
                    setNewPictures((prev) => ({ ...prev, [slot.key]: file }))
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
            {formError && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600">
                {formError}
              </p>
            )}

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
        query={toolbarQuery}
        onQueryChange={setToolbarQuery}
        queryPlaceholder="ค้นหา Serial, ชื่ออุปกรณ์ หรือ ยี่ห้อ"
        filter1={typeFilter}
        onFilter1Change={setTypeFilter}
        filter1DefaultLabel="- ประเภท -"
        filter1Options={optionValues(settings, "DEVICE_TYPE").map((t) => ({
          value: t,
          label: t,
        }))}
        filter2={statusFilter}
        onFilter2Change={setStatusFilter}
        filter2DefaultLabel="- สถานะอุปกรณ์ -"
        filter2Options={(
          Object.keys(DEVICE_STATUS_LABEL) as Device["status"][]
        ).map((s) => ({
          value: s,
          label: DEVICE_STATUS_LABEL[s],
        }))}
        onSearchSubmit={(e) => {
          e.preventDefault();
          setApplied({
            query: toolbarQuery,
            type: typeFilter,
            status: statusFilter,
          });
          setCurrentPage(1);
        }}
        onOpenAdd={openAddForm}
      />

      <TableCardShell
        pageSize={pageSize}
        onPageSizeChange={(s) => {
          setPageSize(s);
          setCurrentPage(1);
        }}
        quickSearch={quickSearch}
        onQuickSearchChange={(v) => {
          setQuickSearch(v);
          setCurrentPage(1);
        }}
        currentPage={safePage}
        totalPages={totalPages}
        totalCount={filtered.length}
        onPageChange={setCurrentPage}
      >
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
            {paginated.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-xs text-muted-foreground"
                >
                  ไม่พบข้อมูลอุปกรณ์ที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              paginated.map((item, idx) => {
                const displayName = item.device_name;
                return (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-muted/35"
                  >
                    <td className="px-4 py-3 text-center text-muted-foreground">
                      {(safePage - 1) * pageSize + idx + 1}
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
                        onEdit={() => openEditForm(item)}
                        onDelete={() => openDelete(item)}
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
                { label: "ประเภท", value: viewing.device_type, icon: LaptopIcon },
                {
                  label: "ยี่ห้อ / รุ่น",
                  value: [viewing.brand, viewing.model].filter(Boolean).join(" "),
                  icon: BriefcaseIcon,
                },
                {
                  label: "Serial Number / Service Tag",
                  value: viewing.serial_number && (
                    <span className="font-mono">{viewing.serial_number}</span>
                  ),
                  icon: HashIcon,
                },
                { label: "สี", value: viewing.color, icon: ShapesIcon },
                ...(viewing.teamview_id
                  ? [
                      {
                        label: "TeamViewer ID",
                        value: (
                          <span className="font-mono">{viewing.teamview_id}</span>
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
                      { label: "Harddisk", value: viewing.hdd, icon: PackageIcon },
                      { label: "VGA", value: viewing.vga, icon: MonitorIcon },
                      // Monitor แสดงเฉพาะประเภทที่มีจอ (หรือข้อมูลเก่าที่บันทึกไว้แล้ว)
                      ...(hasMonitor(viewing.device_type) || viewing.monitor
                        ? [{ label: "Monitor", value: viewing.monitor, icon: MonitorIcon, wide: true }]
                        : []),
                    ],
                  },
                ]
              : hasMonitor(viewing.device_type) || viewing.monitor
                ? [
                    {
                      title: "หน้าจอ",
                      fields: [
                        { label: "Monitor", value: viewing.monitor, icon: MonitorIcon, wide: true },
                      ],
                    },
                  ]
                : []),
            ...(viewing.purchase_date || viewing.warranty_expiry
              ? [
                  {
                    title: "การซื้อและประกัน",
                    fields: [
                      { label: "วันที่ซื้อ", value: viewing.purchase_date, icon: CalendarIcon },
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
                      const pic = viewPictures.find((p) => p.slot_key === slot.key);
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
                              {/* รูปมาจากเซิร์ฟเวอร์ API (คนละ origin) จึงใช้ img ธรรมดาแทน next/image */}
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
          footer={
            <button
              type="button"
              onClick={() => {
                const d = viewing;
                setViewing(null);
                openEditForm(d);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-amber-500 px-5 text-[13px] font-medium text-white transition-colors hover:bg-amber-600"
            >
              <PencilIcon size={14} />
              แก้ไขข้อมูล
            </button>
          }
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
