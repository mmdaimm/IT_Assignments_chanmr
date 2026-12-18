"use client";

import { useState, type SubmitEvent } from "react";
import { useServerState } from "@/hooks";
import {
  type SettingCategory,
  type SettingOption,
  createSetting,
  deleteSetting,
  getSettings,
  updateSetting,
} from "@/lib/api";
import { SETTING_CATEGORIES } from "@/lib/constants";
import { ModalShell } from "@/components/ui/management-views";
import { ConfirmDialog, DialogSubject } from "@/components/ui/confirm-dialog";
import { PencilIcon, PlusIcon, Trash2Icon } from "@/components/ui/icons";
import { inputClass as fieldClass } from "@/components/ui/form-fields";
import { errorMessage as errMsg } from "@/lib/utils";

const inputClass = fieldClass();

export function SettingView({
  settings: initial,
}: {
  settings: SettingOption[];
}) {
  const [settings, setSettings] = useServerState(initial);
  const [active, setActive] = useState<SettingCategory>("DEVICE_TYPE");

  const [newValue, setNewValue] = useState("");
  const [newHasSpecs, setNewHasSpecs] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [editing, setEditing] = useState<SettingOption | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editHasSpecs, setEditHasSpecs] = useState(false);
  const [editIsSoftware, setEditIsSoftware] = useState(false);
  const [deleting, setDeleting] = useState<SettingOption | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const category = SETTING_CATEGORIES.find((c) => c.key === active)!;
  // แผนก IT = แผนกที่มีสิทธิ์จัดการระบบ (API กันไว้เช่นกัน) เปลี่ยนชื่อ/ลบแล้วทุกคนจะเสียสิทธิ์
  const isLocked = (o: SettingOption) =>
    o.category === "DEPARTMENT" && o.value.trim().toUpperCase() === "IT";
  const isDeviceType = active === "DEVICE_TYPE";
  const items = settings.filter((o) => o.category === active);
  const countOf = (key: SettingCategory) =>
    settings.filter((o) => o.category === key).length;

  // ดึงรายการใหม่จาก API ทุกครั้งหลังแก้ไข ให้ลำดับและจำนวนการใช้งานตรงกับ DB
  const refresh = async () => setSettings(await getSettings());

  const switchCategory = (key: SettingCategory) => {
    setActive(key);
    setNewValue("");
    setNewHasSpecs(false);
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
        ...(isDeviceType && { has_specs: newHasSpecs }),
      });
      setNewValue("");
      setNewHasSpecs(false);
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
    setEditHasSpecs(o.has_specs);
    setEditIsSoftware(o.is_software);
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
        ...(isDeviceType && {
          has_specs: editHasSpecs,
          is_software: editIsSoftware,
        }),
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
                {isDeviceType && (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={newHasSpecs}
                      onChange={(e) => setNewHasSpecs(e.target.checked)}
                      className="h-4 w-4 accent-cyan-500"
                    />
                    มีสเปคคอม
                  </label>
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
                  ติ๊ก &quot;มีสเปคคอม&quot; เพื่อให้ฟอร์มอุปกรณ์แสดงช่อง CPU, RAM, VGA,
                  Harddisk และ TeamViewer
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
                    {isDeviceType && (
                      <th className="px-4 py-2.5 font-semibold">คุณสมบัติ</th>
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
                        colSpan={isDeviceType ? 4 : 3}
                        className="px-4 py-8 text-center text-muted-foreground"
                      >
                        ยังไม่มี{category.label}
                      </td>
                    </tr>
                  )}
                  {items.map((o) => (
                    <tr key={o.id} className="hover:bg-muted/40">
                      <td className="px-4 py-2.5 font-medium text-foreground">
                        {o.value}
                      </td>
                      {isDeviceType && (
                        <td className="px-4 py-2.5">
                          {o.has_specs || o.is_software ? (
                            <div className="flex flex-wrap gap-1">
                              {o.has_specs && (
                                <span className="rounded-full bg-cyan-500/10 px-2 py-0.5 text-2xs font-medium text-cyan-600 dark:text-cyan-400">
                                  มีสเปคคอม
                                </span>
                              )}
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
                      <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
                        {o.usage_count > 0
                          ? `${o.usage_count} ${category.usedIn}`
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
            {isDeviceType && (
              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={editHasSpecs}
                  onChange={(e) => setEditHasSpecs(e.target.checked)}
                  className="h-4 w-4 accent-cyan-500"
                />
                มีสเปคคอม (แสดงช่อง CPU, RAM, VGA, Harddisk, TeamViewer)
              </label>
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
