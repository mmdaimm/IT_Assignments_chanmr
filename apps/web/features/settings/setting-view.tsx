"use client";

import { useState, type SubmitEvent } from "react";
import { useServerState } from "@/hooks";
import {
  type SettingCategory,
  type SettingOption,
  type SpecGroup,
  createSetting,
  deleteSetting,
  getSettings,
  updateSetting,
} from "@/lib/api";
import { SETTING_CATEGORIES, SPEC_CATEGORIES, SPEC_GROUP_LABEL } from "@/lib/constants";
import { ModalShell } from "@/components/ui/management-views";
import { ConfirmDialog, DialogSubject } from "@/components/ui/confirm-dialog";
import { PencilIcon, PlusIcon, Trash2Icon } from "@/components/ui/icons";
import { inputClass as fieldClass } from "@/components/ui/form-fields";
import { errorMessage as errMsg } from "@/lib/utils";

const inputClass = fieldClass();

/** ค่าใน select กลุ่มสเปค ("" = ไม่มีสเปค / ทุกกลุ่ม) */
const toGroup = (v: string) => (v === "" ? null : (v as SpecGroup));

/** dropdown กลุ่มสเปค: ประเภทอุปกรณ์ = ใช้สเปคกลุ่มไหน · ตัวเลือกสเปค = ใช้กับกลุ่มไหน */
function SpecGroupSelect({
  forDeviceType,
  value,
  onChange,
  id,
  className = "",
}: {
  forDeviceType: boolean;
  value: SpecGroup | null;
  onChange: (v: SpecGroup | null) => void;
  id?: string;
  className?: string;
}) {
  return (
    <select
      id={id}
      value={value ?? ""}
      onChange={(e) => onChange(toGroup(e.target.value))}
      className={`${inputClass} ${className}`}
    >
      <option value="">{forDeviceType ? "ไม่มีช่องสเปค" : "ใช้ได้ทุกกลุ่ม"}</option>
      {(Object.keys(SPEC_GROUP_LABEL) as SpecGroup[]).map((g) => (
        <option key={g} value={g}>
          {forDeviceType ? `สเปค${SPEC_GROUP_LABEL[g]}` : SPEC_GROUP_LABEL[g]}
        </option>
      ))}
    </select>
  );
}

function SpecGroupBadge({ group }: { group: SpecGroup }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-2xs font-medium ${
        group === "COMPUTER"
          ? "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400"
          : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
      }`}
    >
      {SPEC_GROUP_LABEL[group]}
    </span>
  );
}

export function SettingView({
  settings: initial,
}: {
  settings: SettingOption[];
}) {
  const [settings, setSettings] = useServerState(initial);
  const [active, setActive] = useState<SettingCategory>("DEVICE_TYPE");

  const [newValue, setNewValue] = useState("");
  const [newGroup, setNewGroup] = useState<SpecGroup | null>(null);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [editing, setEditing] = useState<SettingOption | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editGroup, setEditGroup] = useState<SpecGroup | null>(null);
  const [editIsSoftware, setEditIsSoftware] = useState(false);
  const [editIsActive, setEditIsActive] = useState(true);
  const [deleting, setDeleting] = useState<SettingOption | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const category = SETTING_CATEGORIES.find((c) => c.key === active)!;
  // แผนก IT = แผนกที่มีสิทธิ์จัดการระบบ (API กันไว้เช่นกัน) เปลี่ยนชื่อ/ลบแล้วทุกคนจะเสียสิทธิ์
  const isLocked = (o: SettingOption) =>
    o.category === "DEPARTMENT" && o.value.trim().toUpperCase() === "IT";
  const isDeviceType = active === "DEVICE_TYPE";
  const isSpec = SPEC_CATEGORIES.includes(active);
  // หมวดที่มีคอลัมน์ "กลุ่มสเปค"
  const hasGroup = isDeviceType || isSpec;
  // สถานที่ = ไซต์งาน โครงการเสร็จแล้วปิดได้ ไม่ต้องขึ้นให้เลือกอีก
  const hasStatus = active === "LOCATION";
  // ที่ปิดแล้วอยู่ท้ายรายการ
  const items = settings
    .filter((o) => o.category === active)
    .sort((a, b) => Number(b.is_active) - Number(a.is_active));
  const columnCount = 3 + (hasGroup ? 1 : 0) + (hasStatus ? 1 : 0);
  const countOf = (key: SettingCategory) =>
    settings.filter((o) => o.category === key).length;

  // ดึงรายการใหม่จาก API ทุกครั้งหลังแก้ไข ให้ลำดับและจำนวนการใช้งานตรงกับ DB
  const refresh = async () => setSettings(await getSettings());

  const switchCategory = (key: SettingCategory) => {
    setActive(key);
    setNewValue("");
    setNewGroup(null);
    setAddError(null);
  };

  const handleAdd = async (e: SubmitEvent) => {
    e.preventDefault();
    const value = newValue.trim();
    if (!value) return;
    setAdding(true);
    setAddError(null);
    try {
      await createSetting({
        category: active,
        value,
        ...(hasGroup && { spec_group: newGroup }),
      });
      setNewValue("");
      await refresh();
    } catch (err) {
      setAddError(errMsg(err, "เพิ่มตัวเลือกไม่สำเร็จ"));
    } finally {
      setAdding(false);
    }
  };

  const openEdit = (o: SettingOption) => {
    setEditing(o);
    setEditValue(o.value);
    setEditGroup(o.spec_group);
    setEditIsSoftware(o.is_software);
    setEditIsActive(o.is_active);
    setModalError(null);
  };

  const openDelete = (o: SettingOption) => {
    setDeleting(o);
    setModalError(null);
  };

  const closeModal = () => {
    if (busy) return;
    setEditing(null);
    setDeleting(null);
  };

  const handleEdit = async (e: SubmitEvent) => {
    e.preventDefault();
    if (!editing) return;
    const value = editValue.trim();
    if (!value) return;
    setBusy(true);
    setModalError(null);
    try {
      await updateSetting(editing.id, {
        value,
        ...(hasGroup && { spec_group: editGroup }),
        ...(isDeviceType && { is_software: editIsSoftware }),
        ...(hasStatus && { is_active: editIsActive }),
      });
      await refresh();
      setEditing(null);
    } catch (err) {
      setModalError(errMsg(err, "บันทึกไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    setModalError(null);
    try {
      await deleteSetting(deleting.id);
      await refresh();
      setDeleting(null);
    } catch (err) {
      setModalError(errMsg(err, "ลบไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  const renaming =
    editing && editValue.trim() && editValue.trim() !== editing.value;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">ตั้งค่าตัวเลือก</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          จัดการรายการที่แสดงใน dropdown ของฟอร์มอุปกรณ์และฟอร์มพนักงาน
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-[220px_1fr]">
        {/* เมนูหมวด */}
        <nav
          aria-label="หมวดตัวเลือก"
          className="flex h-fit gap-1 overflow-x-auto rounded-xl border border-border bg-card p-2 shadow-card md:flex-col"
        >
          {SETTING_CATEGORIES.map((c) => {
            const isActive = c.key === active;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => switchCategory(c.key)}
                aria-current={isActive ? "page" : undefined}
                className={`flex shrink-0 items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors ${
                  isActive
                    ? "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400"
                    : "text-foreground hover:bg-muted/70"
                }`}
              >
                <span>{c.label}</span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-2xs text-muted-foreground">
                  {countOf(c.key)}
                </span>
              </button>
            );
          })}
        </nav>

        {/* รายการของหมวดที่เลือก */}
        <section className="overflow-hidden rounded-xl border border-cyan-500/40 bg-card shadow-card">
          <div className="bg-cyan-500 px-5 py-3 text-sm font-semibold text-white">
            {category.label}
          </div>

          <div className="space-y-4 p-5">
            <form onSubmit={handleAdd} className="space-y-2">
              <label
                htmlFor="new-option"
                className="block text-xs font-semibold text-foreground"
              >
                เพิ่ม{category.label}
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  id="new-option"
                  type="text"
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  maxLength={100}
                  placeholder={`ชื่อ${category.label}`}
                  className={`${inputClass} min-w-0 flex-1 basis-60`}
                />
                {hasGroup && (
                  <SpecGroupSelect
                    forDeviceType={isDeviceType}
                    value={newGroup}
                    onChange={setNewGroup}
                    className="w-auto basis-48"
                  />
                )}
                <button
                  type="submit"
                  disabled={adding || !newValue.trim()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-cyan-500 px-4 text-xs font-medium text-white shadow-xs transition-colors hover:bg-cyan-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <PlusIcon size={14} />
                  {adding ? "กำลังเพิ่ม..." : "เพิ่ม"}
                </button>
              </div>
              {isDeviceType && (
                <p className="text-[11px] text-muted-foreground">
                  เลือกกลุ่มสเปคเพื่อให้ฟอร์มอุปกรณ์แสดงช่อง CPU, RAM, VGA, Harddisk และ
                  TeamViewer พร้อมตัวเลือกสเปคของกลุ่มนั้น
                </p>
              )}
              {isSpec && (
                <p className="text-[11px] text-muted-foreground">
                  ฟอร์มอุปกรณ์จะแสดงตัวเลือกนี้เฉพาะประเภทที่ใช้สเปคกลุ่มเดียวกัน
                  เลือก &quot;ใช้ได้ทุกกลุ่ม&quot; ถ้าใช้ได้ทั้งคอมและมือถือ
                </p>
              )}
              {addError && (
                <p className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-600 dark:bg-rose-500/10">
                  {addError}
                </p>
              )}
            </form>

            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/60 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">ชื่อ</th>
                    {hasGroup && (
                      <th className="px-4 py-2.5 font-semibold">
                        {isDeviceType ? "คุณสมบัติ" : "กลุ่มสเปค"}
                      </th>
                    )}
                    {hasStatus && (
                      <th className="w-36 px-4 py-2.5 font-semibold">สถานะ</th>
                    )}
                    <th className="px-4 py-2.5 text-right font-semibold">
                      ใช้งานอยู่
                    </th>
                    <th className="w-24 px-4 py-2.5 text-center font-semibold">
                      จัดการ
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.length === 0 && (
                    <tr>
                      <td
                        colSpan={columnCount}
                        className="px-4 py-8 text-center text-muted-foreground"
                      >
                        ยังไม่มี{category.label}
                      </td>
                    </tr>
                  )}
                  {items.map((o) => (
                    <tr key={o.id} className="hover:bg-muted/40">
                      <td
                        className={`px-4 py-2.5 font-medium ${o.is_active ? "text-foreground" : "text-muted-foreground"}`}
                      >
                        {o.value}
                      </td>
                      {isSpec && (
                        <td className="px-4 py-2.5">
                          {o.spec_group ? (
                            <SpecGroupBadge group={o.spec_group} />
                          ) : (
                            <span className="text-muted-foreground">ทุกกลุ่ม</span>
                          )}
                        </td>
                      )}
                      {isDeviceType && (
                        <td className="px-4 py-2.5">
                          {o.spec_group || o.is_software ? (
                            <div className="flex flex-wrap gap-1">
                              {o.spec_group && <SpecGroupBadge group={o.spec_group} />}
                              {o.is_software && (
                                <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-2xs font-medium text-violet-600 dark:text-violet-400">
                                  ซอฟต์แวร์
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </td>
                      )}
                      {hasStatus && (
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-2xs font-medium ${
                              o.is_active
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                : "bg-slate-500/10 text-slate-600 dark:text-slate-400"
                            }`}
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
                            {o.is_active ? "ใช้งานอยู่" : "ปิดโครงการแล้ว"}
                          </span>
                          {/* ปิดโครงการแล้วแต่ยังมีอุปกรณ์ค้างที่ไซต์ = ต้องรับคืน */}
                          {o.site_devices > 0 && (
                            <span
                              className={`mt-1 block text-2xs ${
                                o.is_active
                                  ? "text-muted-foreground"
                                  : "font-medium text-amber-700 dark:text-amber-400"
                              }`}
                            >
                              {o.is_active
                                ? `อุปกรณ์ที่ไซต์ ${o.site_devices} เครื่อง`
                                : `ยังมีอุปกรณ์ค้าง ${o.site_devices} เครื่อง รับคืนได้ที่หน้าหลัก`}
                            </span>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
                        {o.usage_count > 0
                          ? hasStatus && o.site_devices > 0
                            ? [
                                o.usage_count - o.site_devices > 0 &&
                                  `${o.usage_count - o.site_devices} ${category.usedIn}`,
                                `อุปกรณ์ ${o.site_devices} เครื่อง`,
                              ]
                                .filter(Boolean)
                                .join(" · ")
                            : `${o.usage_count} ${category.usedIn}`
                          : "-"}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(o)}
                            disabled={isLocked(o)}
                            title={isLocked(o) ? "แผนกที่มีสิทธิ์จัดการระบบ แก้ไขชื่อไม่ได้" : "แก้ไข"}
                            aria-label={`แก้ไข ${o.value}`}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-amber-500 transition-colors hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
                          >
                            <PencilIcon size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDelete(o)}
                            disabled={o.usage_count > 0 || isLocked(o)}
                            title={
                              isLocked(o)
                                ? "แผนกที่มีสิทธิ์จัดการระบบ ลบไม่ได้"
                                : o.usage_count > 0
                                ? `ลบไม่ได้ ยังมี${category.usedIn}ใช้อยู่ ${o.usage_count} รายการ`
                                : "ลบ"
                            }
                            aria-label={`ลบ ${o.value}`}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-rose-500 transition-colors hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
                          >
                            <Trash2Icon size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      {editing && (
        <ModalShell title={`แก้ไข${category.label}`} onClose={closeModal}>
          <form onSubmit={handleEdit} className="space-y-4 text-xs">
            <div>
              <label
                htmlFor="edit-option"
                className="mb-1.5 block font-semibold text-foreground"
              >
                ชื่อ
              </label>
              <input
                id="edit-option"
                type="text"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                maxLength={100}
                autoFocus
                className={inputClass}
              />
            </div>
            {hasGroup && (
              <div>
                <label htmlFor="edit-group" className="mb-1.5 block font-semibold text-foreground">
                  กลุ่มสเปค
                </label>
                <SpecGroupSelect
                  id="edit-group"
                  forDeviceType={isDeviceType}
                  value={editGroup}
                  onChange={setEditGroup}
                />
              </div>
            )}
            {isDeviceType && (
              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={editIsSoftware}
                  onChange={(e) => setEditIsSoftware(e.target.checked)}
                  className="h-4 w-4 accent-violet-500"
                />
                เป็นซอฟต์แวร์ (เลือกชื่อโปรแกรมจากหัวข้อ Software, ไม่มียี่ห้อ รุ่น สี และรูป)
              </label>
            )}
            {hasStatus && (
              <div>
                <span className="mb-1.5 block font-semibold text-foreground">สถานะ</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: true, label: "ใช้งานอยู่", hint: "แสดงให้เลือกในฟอร์ม" },
                    { value: false, label: "ปิดโครงการแล้ว", hint: "ไม่แสดงให้เลือกอีก" },
                  ].map((opt) => (
                    <label
                      key={String(opt.value)}
                      className={`flex cursor-pointer flex-col rounded-lg border px-3 py-2 transition-colors ${
                        editIsActive === opt.value
                          ? "border-cyan-500 bg-cyan-500/5"
                          : "border-border hover:bg-muted/50"
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium text-foreground">
                        <input
                          type="radio"
                          name="edit-active"
                          checked={editIsActive === opt.value}
                          onChange={() => setEditIsActive(opt.value)}
                          className="h-3.5 w-3.5 accent-cyan-500"
                        />
                        {opt.label}
                      </span>
                      <span className="mt-0.5 pl-5 text-2xs text-muted-foreground">{opt.hint}</span>
                    </label>
                  ))}
                </div>
                {!editIsActive && editing.usage_count - editing.site_devices > 0 && (
                  <p className="mt-2 text-2xs text-muted-foreground">
                    พนักงาน {editing.usage_count - editing.site_devices} คนที่อยู่สถานที่นี้ยังแสดงสถานที่เดิม
                    คนที่ยังทำงานอยู่จะขึ้นแจ้งเตือนในหน้ารายชื่อพนักงานให้แก้ไขสถานที่ใหม่
                    คนที่ลาออกแล้วคงสถานที่เดิมไว้
                  </p>
                )}
                {!editIsActive && editing.site_devices > 0 && (
                  <p className="mt-2 text-2xs text-amber-700 dark:text-amber-400">
                    ยังมีอุปกรณ์ที่ไซต์นี้ {editing.site_devices} เครื่อง เมื่อได้รับของกลับมาแล้ว
                    กด &quot;รับคืนจากไซต์&quot; ที่หน้าหลัก
                  </p>
                )}
              </div>
            )}
            {renaming && editing.usage_count > 0 && (
              <p className="rounded-md bg-amber-50 px-3 py-2 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
                ข้อมูล{category.usedIn} {editing.usage_count} รายการที่ใช้ &quot;
                {editing.value}&quot; จะเปลี่ยนเป็น &quot;{editValue.trim()}&quot;
                ด้วย
              </p>
            )}
            {modalError && (
              <p className="rounded-md bg-rose-50 px-3 py-2 text-rose-600 dark:bg-rose-500/10">
                {modalError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={closeModal}
                className="h-9 rounded-lg border border-border px-4 font-medium text-foreground hover:bg-muted"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={busy || !editValue.trim()}
                className="h-9 rounded-lg bg-cyan-500 px-4 font-medium text-white hover:bg-cyan-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? "กำลังบันทึก..." : "บันทึก"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {deleting && (
        <ConfirmDialog
          tone="danger"
          title={`ลบ${category.label}นี้?`}
          description={`ตัวเลือกนี้จะหายจาก dropdown ของฟอร์ม${category.usedIn}`}
          subject={
            <DialogSubject
              title={deleting.value}
              subtitle={`ตัวเลือก${category.label} · ยังไม่มี${category.usedIn}ใช้งาน`}
            />
          }
          error={modalError}
          busy={busy}
          busyLabel="กำลังลบ..."
          confirmLabel="ลบตัวเลือก"
          onConfirm={handleDelete}
          onClose={closeModal}
        />
      )}
    </div>
  );
}
