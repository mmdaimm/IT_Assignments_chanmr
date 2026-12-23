"use client";

import { useEffect, useState } from "react";
import {
  createReturnOnBehalf,
  getEmployee,
  getEmployees,
  type DeviceRequest,
  type Employee,
  type HeldDevice,
} from "@/lib/api";
import { errorMessage } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, SelectInput, TextInput, inputClass } from "@/components/ui/form-fields";
import { Undo2Icon } from "@/components/ui/icons";

/** วันนี้ตามเวลาไทย (YYYY-MM-DD) */
const thaiToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

/**
 * IT ออกใบคืนแทนพนักงาน (ลาออก หรือ log in ไม่ได้) เลือกพนักงาน แล้วติ๊กเครื่องที่จะคืน (ใบละ 1 เครื่อง)
 * ใบที่ได้เหมือนใบคืนปกติ: IT ออกใบ → พิมพ์ให้พนักงานเซ็นตอนคืน → IT อัปโหลดใบที่เซ็นแทน → อนุมัติ
 */
export function ReturnOnBehalfDialog({
  initialEmployeeId,
  onCreated,
  onClose,
}: {
  /** มาจากหน้าพนักงาน (เพิ่งเปลี่ยนเป็นออกแล้ว) เลือกพนักงานไว้ให้ */
  initialEmployeeId?: number;
  onCreated: (created: DeviceRequest[]) => void;
  onClose: () => void;
}) {
  const [employees, setEmployees] = useState<Employee[] | null>(null);
  const [employeeId, setEmployeeId] = useState(initialEmployeeId ? String(initialEmployeeId) : "");
  const [devices, setDevices] = useState<HeldDevice[] | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [returnDue, setReturnDue] = useState(thaiToday());
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // พนักงานที่ยังถืออุปกรณ์อยู่ (คนที่ลาออกแล้วขึ้นก่อน)
  useEffect(() => {
    getEmployees()
      .then((list) =>
        setEmployees(
          list
            .filter((e) => e.device_count > 0)
            .sort(
              (a, b) =>
                Number(a.status === "ACTIVE") - Number(b.status === "ACTIVE") ||
                a.employee_code.localeCompare(b.employee_code),
            ),
        ),
      )
      .catch((err) => setError(errorMessage(err, "โหลดรายชื่อพนักงานไม่สำเร็จ")));
  }, []);

  // เครื่องที่พนักงานคนนี้ถืออยู่ (ติ๊กไว้ทุกเครื่อง)
  useEffect(() => {
    if (!employeeId) return;
    let alive = true;
    getEmployee(Number(employeeId))
      .then((emp) => {
        if (!alive) return;
        setDevices(emp.devices);
        setPicked(emp.devices.map((d) => d.device_id));
        setDetails(emp.status === "INACTIVE" ? "พนักงานลาออก" : "");
      })
      .catch((err) => alive && setError(errorMessage(err, "โหลดอุปกรณ์ของพนักงานไม่สำเร็จ")));
    return () => {
      alive = false;
    };
  }, [employeeId]);

  const pickEmployee = (id: string) => {
    setEmployeeId(id);
    setDevices(null);
    setPicked([]);
    setError(null);
  };

  const toggle = (id: number) =>
    setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  const handleCreate = async () => {
    if (!employeeId) return setError("กรุณาเลือกพนักงาน");
    if (picked.length === 0) return setError("กรุณาเลือกอุปกรณ์ที่จะคืนอย่างน้อย 1 เครื่อง");
    if (!returnDue) return setError("กรุณาระบุกำหนดคืน");
    setBusy(true);
    setError(null);
    const created: DeviceRequest[] = [];
    const failed: string[] = [];
    // ใบละ 1 เครื่อง ส่งทีละใบ เครื่องที่ไม่ผ่าน (เช่น มีใบคืนค้างอยู่แล้ว) แจ้งเป็นรายเครื่อง
    for (const id of picked) {
      const d = devices?.find((x) => x.device_id === id);
      try {
        created.push(
          await createReturnOnBehalf({
            employee_id: Number(employeeId),
            device_id: id,
            return_due: returnDue,
            details: details.trim() || null,
          }),
        );
      } catch (err) {
        failed.push(`${d?.asset_code ?? d?.device_name ?? id}: ${errorMessage(err, "ออกใบไม่สำเร็จ")}`);
      }
    }
    setBusy(false);
    if (created.length > 0) onCreated(created);
    if (failed.length > 0) {
      setPicked((list) => list.filter((id) => !created.some((r) => r.upgrade_device_id === id)));
      setError(
        `${created.length > 0 ? `สร้างแล้ว ${created.length} ใบ · ` : ""}ไม่สำเร็จ ${failed.length} เครื่อง: ${failed.join(" / ")}`,
      );
      return;
    }
    onClose();
  };

  const employee = employees?.find((e) => String(e.id) === employeeId);

  return (
    <ConfirmDialog
      tone="info"
      icon={Undo2Icon}
      title="ออกใบคืนแทนพนักงาน"
      description="สำหรับพนักงานที่ลาออกหรือ log in ไม่ได้ ระบบสร้างใบคืนให้ 1 ใบต่อ 1 เครื่อง แล้วทำต่อเหมือนใบคืนปกติ: ออกใบ → พิมพ์ให้พนักงานเซ็นตอนนำเครื่องมาคืน → อัปโหลดใบที่เซ็นแทนพนักงาน → อนุมัติ"
      error={error}
      confirmLabel={picked.length > 1 ? `สร้างใบคืน ${picked.length} ใบ` : "สร้างใบคืน"}
      busyLabel="กำลังสร้าง..."
      cancelLabel="ปิด"
      busy={busy}
      wide
      onConfirm={handleCreate}
      onClose={() => !busy && onClose()}
    >
      <div className="mt-4 space-y-4 text-left">
        <Field label="พนักงาน" required>
          <SelectInput
            value={employeeId}
            onChange={(e) => pickEmployee(e.target.value)}
            placeholder={employees === null ? "กำลังโหลด..." : "- เลือกพนักงานที่ถืออุปกรณ์อยู่ -"}
            options={(employees ?? []).map((e) => ({
              value: String(e.id),
              label: `${e.employee_code} · ${e.first_name} ${e.last_name}${
                e.status === "INACTIVE" ? " (ลาออก)" : ""
              } · ${e.device_count} เครื่อง`,
            }))}
          />
        </Field>

        {employeeId && (
          <fieldset className="rounded-xl border border-border p-4">
            <legend className="px-1 text-xs font-semibold text-foreground">
              อุปกรณ์ที่จะคืน{employee && ` (${employee.first_name} ${employee.last_name})`}
            </legend>
            {devices === null ? (
              <p className="text-xs text-muted-foreground">กำลังโหลด...</p>
            ) : devices.length === 0 ? (
              <p className="text-xs text-muted-foreground">พนักงานคนนี้ไม่ได้ถืออุปกรณ์แล้ว</p>
            ) : (
              <ul className="space-y-1.5">
                {devices.map((d) => (
                  <li key={d.device_id}>
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 text-xs hover:bg-muted/50">
                      <input
                        type="checkbox"
                        checked={picked.includes(d.device_id)}
                        onChange={() => toggle(d.device_id)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                      />
                      <span>
                        <span className="font-medium text-foreground">
                          {d.asset_code && <span className="font-mono">{d.asset_code} · </span>}
                          {d.device_type} · {d.device_name}
                        </span>
                        <span className="block text-2xs text-muted-foreground">
                          {[[d.brand, d.model].filter(Boolean).join(" "), d.serial_number && `S/N ${d.serial_number}`]
                            .filter(Boolean)
                            .join(" · ")}
                          {` · เบิกเมื่อ ${d.assigned_at.slice(0, 10)}`}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>
        )}

        <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
          <Field label="กำหนดคืน" required>
            <TextInput size="sm" type="date" value={returnDue} onChange={(e) => setReturnDue(e.target.value)} />
          </Field>
          <Field label="เหตุผลที่คืน">
            <input
              maxLength={200}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="เช่น พนักงานลาออก"
              className={inputClass("sm")}
            />
          </Field>
        </div>
      </div>
    </ConfirmDialog>
  );
}
