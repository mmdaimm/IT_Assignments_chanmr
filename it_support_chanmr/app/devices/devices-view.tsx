'use client';

import { useMemo, useState,useEffect, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
    type Device,
    type DeviceType,
    getDeviceDisplayName,
    getDevices
} from '@/lib/api';
import {
  ChevronRightIcon,
} from "../components/icons";
import {
  TableCardShell,
  FilterToolbarCard,
  ModalShell,
  RowActions,
  ATTACHMENT_SLOTS,
  AttachmentUploadSlot
} from '../components/management-views';
import {
  DeviceAttachments,
  HARDDISK_OPTIONS,
  MONITOR_OPTIONS,
  RAM_OPTIONS,
  CPU_OPTIONS,

} from '../components/dashboard-data'
import { 
  DEVICE_STATUS_DOT,
  DEVICE_STATUS_LABEL,
  DEVICE_TYPES
} from '@/lib/constants';

type DeviceForm = {
  device_type: DeviceType | '';
  brand: string;
  model: string;
  serial_number: string;
  teamview_id: string;
  color: string;
  cpu: string;
  ram: string;
  vga: string;
  monitor: string;
  status: Device['status'];
  notes: string;
};

const EMPTY_FORM: DeviceForm = {
  device_type: '', brand: '', model: '', serial_number: '', teamview_id: '',
  color: '', cpu: '', ram: '', vga: '', monitor: '', status: 'AVAILABLE', notes: '',
};

// const toForm = (d: Device): DeviceForm => ({
//   device_type: d.device_type,
//   brand: d.brand ?? '',
//   model: d.model ?? '',
//   serial_number: d.serial_number ?? '',
//   teamview_id: d.teamview_id ?? '',
//   color: d.color ?? '',
//   cpu: d.cpu ?? '',
//   ram: d.ram ?? '',
//   vga: d.vga ?? '',
//   monitor: d.monitor ?? '',
//   status: d.status,            // ใช้ค่าจริง ไม่แปลง
//   notes: d.notes ?? '',
// });

const nz = (v: string) => v.trim() || null;

export function DevicesView({ devices }: { devices: Device[] }) {
  const router = useRouter();
  const [fetcheddevices, setFetchedDevices] = useState<Device[]>([]);
  const [formMode, setFormMode] = useState<"list" | "add" | "edit">("list");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deviceType, setDeviceType] = useState<string>("");
  const [brand, setBrand] = useState("");
  const [modelName, setModelName] = useState("");
  const [serialNo, setSerialNo] = useState("");
  const [color, setColor] = useState("");
  const [cpu, setCpu] = useState("");
  const [ram, setRam] = useState("");
  const [vga, setVga] = useState("");
  const [hdd, setHdd] = useState("");
  const [monitor, setMonitor] = useState("");
  const [activeRadio, setActiveRadio] = useState<"AVAILABLE" | "REPAIR" | "RETIRED">(
      "AVAILABLE"
  );
  const [teamViewer, setTeamViewer] = useState("");
  const [notes, setNotes] = useState("");
  const [attachments, setAttachments] = useState<DeviceAttachments>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [toolbarQuery, setToolbarQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  
  useEffect(() => {
    if (devices && devices.length > 0) return;
    getDevices()
      .then(setFetchedDevices)
      .catch((err) => console.error('Failed to fetch devices:', err));
  }, [devices]);
  const listDevices = fetcheddevices.length > 0 ? fetcheddevices : (devices ?? []);
  
  const [applied, setApplied] = useState({
      query: "",
      type: "all",
      status: "all",
    });
  const [quickSearch, setQuickSearch] = useState("");
  const filtered = useMemo(() => {
      const qQuick = quickSearch.trim().toLowerCase();
      const qToolbar = applied.query.trim().toLowerCase();
      
      return listDevices.filter((item) => {
        if (applied.type !== "all" && item.device_type !== applied.type)
          return false;
        if (applied.status !== "all" && item.status !== applied.status)
          return false;
        const text =
          `${item.serial_number} ${item.model} ${item.brand} ${item.device_type}`.toLowerCase();
        if (qQuick && !text.includes(qQuick)) return false;
        if (qToolbar && !text.includes(qToolbar)) return false;
        return true;
      });
  }, [listDevices, applied, quickSearch]);
    const [pageSize, setPageSize] = useState(10);
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginated = useMemo(
        () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
        [filtered, safePage, pageSize]
    );
  const openAddForm = () => {
    setEditingId(null);
    setDeviceType("");
    setBrand("");
    setModelName("");
    setSerialNo("");
    setColor("");
    setCpu("");
    setRam("");
    setVga("");
    setHdd("");
    setMonitor("");
    setActiveRadio("AVAILABLE");
    setTeamViewer("");
    setNotes("");
    setFormMode("add");
  };

  const openEditForm = (d: Device) => {
      setEditingId(d.id);
      setDeviceType(d.device_type);
      setBrand(d.brand ?? "");
      setModelName(d.model?? "");
      setSerialNo(d.serial_number ?? "");
      setColor(d.color ?? "");
      setCpu(d.cpu ?? "");
      setRam(d.ram ?? "");
      setVga(d.vga ?? "");
      setHdd(d.hdd ?? "");
      setMonitor(d.monitor ?? "");
      setActiveRadio(d.status === "AVAILABLE" ? "REPAIR" : "RETIRED");
      setTeamViewer(d.teamview_id ?? "");
      setNotes(d.notes ?? "");
      setFormMode("edit");
    };

    const [deleting, setDeleting] = useState<Device | null>(null);
    const [viewing, setViewing] = useState<Device | null>(null);

    const handleSaveForm = async  (e: React.FormEvent) => {
        e.preventDefault();
        if (!deviceType) return;
    
        const trimmed = {
            device_type: deviceType as Device['device_type'],
            brand: brand.trim() || null,
            model: modelName.trim() || null,
            serial_number: serialNo.trim() || null,
            teamview_id: teamViewer.trim() || null,
        };
        const resolvedTitle =
            getDeviceDisplayName(trimmed);
        if (!resolvedTitle) return;

        const mappedStatus: Device['status'] =
            activeRadio === 'AVAILABLE' ? 'AVAILABLE' : 'RETIRED';
        
        const payload = {
            ...trimmed,
           color: color.trim() || null,
           cpu: cpu || null,
           vga: vga.trim() || null,
           ram: ram || null,
           monitor: monitor || null,
           picture: null,
           status: mappedStatus,
           notes: notes.trim() || null,
        };

        const isEdit = formMode === 'edit' && editingId !== null;
        const url = isEdit ? `${process.env.NEXT_PUBLIC_API_URL}/devices/${editingId}`
            : `${process.env.NEXT_PUBLIC_API_URL}/devices`;

        const res = await fetch(url, {
            method: isEdit ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });

        if (!res.ok) {
            const errBody = await res.json().catch(() => null);
            alert(errBody?.message ?? 'บันทึกอุปกรณ์ไม่สำเร็จ');
            return;
        }

        const body = await res.json().catch(() => null);
        const returned = body?.data ?? body;

        if (isEdit) {
            setFetchedDevices((prev) =>
                prev.map((d) =>
                d.id === editingId ? { ...d, ...payload, ...(returned?.id ? returned : {}) } : d,
                ),
            );
        } else {
            const created: Device = {
              id: returned?.id ?? Date.now(),
              purchase_date: null,
              warranty_expiry: null,
              ...payload,
              ...(returned?.id ? returned : {}),
            };
            setFetchedDevices((prev) => [created, ...prev]);
            setCurrentPage(1);
        }
        setFormMode('list');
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
              onSubmit={handleSaveForm}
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
                      ชื่ออุปกรณ์ <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={getDeviceDisplayName({
                          device_type: (deviceType || 'OTHER') as Device['device_type'],
                          brand: brand.trim() || null,
                          model: modelName.trim() || null,
                          serial_number: serialNo.trim() || null,
                          teamview_id: teamViewer.trim() || null,
                        })}
                      placeholder="ex. หน้าจอคอม, เครื่องปริ้น"
                      className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    />
                  </div>
    
                  {/* ประเภท */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">
                      ประเภท <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={deviceType}
                      onChange={(e) => setDeviceType(e.target.value)}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    >
                      <option value="">- ประเภท -</option>
                      {DEVICE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
    
                  {/* ยี่ห้อ */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">
                      ยี่ห้อ <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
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
                      value={modelName}
                      onChange={(e) => setModelName(e.target.value)}
                      placeholder="ex. รุ่น S2318H"
                      className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    />
                  </div>
    
                  {/* Serial Number / Service Tag */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">
                      Serial Number / Service Tag ของอุปกรณ์{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={serialNo}
                      onChange={(e) => setSerialNo(e.target.value)}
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
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      placeholder="ex. ดำ แดง ขาว"
                      className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    />
                  </div>
    
                  {/* CPU */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">
                      CPU <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={cpu}
                      onChange={(e) => setCpu(e.target.value)}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    >
                      <option value="">- CPU -</option>
                      {CPU_OPTIONS.map((c) => (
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
                      value={ram}
                      onChange={(e) => setRam(e.target.value)}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    >
                      <option value="">- RAM -</option>
                      {RAM_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
    
                  {/* VGA */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">
                      VGA <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={vga}
                      onChange={(e) => setVga(e.target.value)}
                      placeholder="ex. Nvidia"
                      className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    />
                  </div>
    
                  {/* HARDDISK */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">
                      HARDDISK
                    </label>
                    <select
                      value={hdd}
                      onChange={(e) => setHdd(e.target.value)}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    >
                      <option value="">- Harddisk -</option>
                      {HARDDISK_OPTIONS.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
    
                  {/* Monitor */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-foreground">
                      Monitor <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={monitor}
                      onChange={(e) => setMonitor(e.target.value)}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    >
                      <option value="">- Monitor -</option>
                      {MONITOR_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m}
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
                      value={teamViewer}
                      onChange={(e) => setTeamViewer(e.target.value)}
                      placeholder="ex. 1212221111"
                      className="h-10 w-full rounded-lg border border-border bg-background px-3.5 text-[13px] text-foreground outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>
    
                {/* สถานะ */}
                <div className="flex flex-wrap items-center gap-6 pt-1">
                  <span className="text-xs font-semibold text-foreground">
                    สถานะ <span className="text-rose-500">*</span>
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <input
                      type="radio"
                      name="device-status"
                      checked={activeRadio === "AVAILABLE"}
                      onChange={() => setActiveRadio("AVAILABLE")}
                      className="h-4 w-4 accent-emerald-600"
                    />
                    <span>ใช้งาน</span>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-rose-500">
                    <input
                      type="radio"
                      name="device-status"
                      checked={activeRadio === "RETIRED"}
                      onChange={() => setActiveRadio("RETIRED")}
                      className="h-4 w-4 accent-rose-500"
                    />
                    <span>ไม่ใช้งาน</span>
                  </label>
                </div>
    
                {/* รายละเอียดเพิ่มเติม */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-foreground">
                    รายละเอียดเพิ่มเติม
                  </label>
                  <div className="overflow-hidden rounded-lg border border-border bg-background">
                    <div className="flex flex-wrap items-center gap-3 border-b border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                      <span>ไฟล์</span>
                      <span>แก้ไข</span>
                      <span>มุมมอง</span>
                      <span>แทรก</span>
                      <span>รูปแบบ</span>
                      <span>เครื่องมือ</span>
                      <span>ตาราง</span>
                      <span className="ml-auto font-semibold text-foreground">
                        B &nbsp; I
                      </span>
                    </div>
                    <textarea
                      rows={6}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="กรอกรายละเอียดเพิ่มเติมเกี่ยวกับอุปกรณ์..."
                      className="w-full resize-y bg-transparent p-3.5 text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
                    />
                  </div>
                </div>
    
                {/* รูปภาพประกอบ 5 ช่อง */}
                <div className="grid gap-4 pt-1 md:grid-cols-2">
                  {ATTACHMENT_SLOTS.map((slot) => (
                    <AttachmentUploadSlot
                      key={slot.key}
                      label={slot.label}
                      fileName={attachments[slot.key]}
                      onSelectFile={(name) =>
                        setAttachments((prev) => ({ ...prev, [slot.key]: name }))
                      }
                      onClearFile={() =>
                        setAttachments((prev) => {
                          const next = { ...prev };
                          delete next[slot.key];
                          return next;
                        })
                      }
                    />
                  ))}
                </div>
    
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
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sky-500 px-5 text-xs font-medium text-white transition-colors hover:bg-sky-600"
                  >
                    <span>บันทึก</span>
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
            filter1Options={DEVICE_TYPES.map((t) => ({
              value: t,
              label: t,
            }))}
            filter2={statusFilter}
            onFilter2Change={setStatusFilter}
            filter2DefaultLabel="- สถานะอุปกรณ์ -"
            filter2Options={[
              { value: "available", label: "ใช้งาน" },
              { value: "assigned", label: "ถูกเบิกใช้งาน" },
              { value: "maintenance", label: "ส่งซ่อม" },
              { value: "retired", label: "ไม่ใช้งาน" },
            ]}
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
                        const displayName = getDeviceDisplayName(item);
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
                                    {[item.brand, item.model].filter(Boolean).join(' ') || '-'}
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
                                    onView={() => setViewing(item)}
                                    onEdit={() => openEditForm(item)}
                                    onDelete={() => setDeleting(item)}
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
            <ModalShell title="รายละเอียดอุปกรณ์" onClose={() => setViewing(null)}>
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">ชื่ออุปกรณ์:</dt>
                  <dd className="font-semibold text-foreground">
                    {getDeviceDisplayName(viewing)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Serial Number:</dt>
                  <dd className="font-semibold text-foreground">
                    {viewing.serial_number}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">ยี่ห้อ / รุ่น:</dt>
                  <dd className="text-foreground">
                    {viewing.brand} {viewing.model}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">ประเภท:</dt>
                  <dd className="text-foreground">{viewing.device_type}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">สเปค (CPU / RAM / HDD):</dt>
                  <dd className="text-right text-foreground">
                    {viewing.cpu || "-"} / {viewing.ram || "-"} /{" "}
                    {viewing.hdd || "-"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">VGA / Monitor:</dt>
                  <dd className="text-right text-foreground">
                    {viewing.vga || "-"} / {viewing.monitor || "-"}
                  </dd>
                </div>
                {viewing.teamview_id && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">TeamViewer:</dt>
                    <dd className="text-foreground">{viewing.teamview_id}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">สถานะ:</dt>
                  <dd className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <span
                      className={`inline-block h-2.5 w-2.5 rounded-full ${
                        DEVICE_STATUS_DOT[viewing.status]
                      }`}
                    />
                    {DEVICE_STATUS_LABEL[viewing.status]}
                  </dd>
                </div>
              </dl>
            </ModalShell>
          )}
        </>
      );
    }