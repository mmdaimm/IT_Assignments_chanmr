"use client";

import { useEffect, useState } from "react";
import {
  createTransferOnBehalf,
  getEmployee,
  getEmployees,
  type DeviceRequest,
  type Employee,
  type HeldDevice,
} from "@/lib/api";
import { errorMessage } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, SelectInput, inputClass } from "@/components/ui/form-fields";
import { ArrowRightLeftIcon } from "@/components/ui/icons";
import {
  TransferFields,
  recipientOptions,
  transferLock,
} from "@/features/requests/transfer-fields";

/**
 * IT ออกใบโอนย้ายแทนผู้ถือเครื่อง (เช่น ผู้ถือลาออก/ย้ายแผนก หรือ log in ไม่ได้)
 * เลือกผู้โอน → ติ๊กเครื่อง (หลายเครื่องได้ ไม่รวมเครื่องยืม) → เลือกผู้รับ → ได้ใบโอนย้าย 1 ใบ
 * ทำต่อเหมือนใบโอนย้ายปกติ: ออกใบ → พิมพ์ให้ 3 ฝ่ายเซ็น → IT อัปโหลดใบที่เซ็น → อนุมัติ (ระบบโอนเครื่องให้)
 */
export function TransferOnBehalfDialog({
  onCreated,
  onClose,
}: {
  onCreated: (created: DeviceRequest) => void;
  onClose: () => void;
}) {
  const [employees, setEmployees] = useState<Employee[] | null>(null);
  const [ownerId, setOwnerId] = useState("");
  const [devices, setDevices] = useState<HeldDevice[] | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [recipientId, setRecipientId] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getEmployees()
      .then(setEmployees)
      .catch((err) => setError(errorMessage(err, "โหลดรายชื่อพนักงานไม่สำเร็จ")));
  }, []);

  // เครื่องที่ผู้โอนถืออยู่ (ไม่ติ๊กให้ IT เลือกเอง)
  useEffect(() => {
    if (!ownerId) return;
    let alive = true;
    getEmployee(Number(ownerId))
      .then((emp) => alive && setDevices(emp.devices))
      .catch((err) => alive && setError(errorMessage(err, "โหลดอุปกรณ์ของพนักงานไม่สำเร็จ")));
    return () => {
      alive = false;
    };
  }, [ownerId]);

  const pickOwner = (id: string) => {
    setOwnerId(id);
    setDevices(null);
    setPicked([]);
    if (id === recipientId) setRecipientId("");
    setError(null);
  };

  const toggle = (id: number) =>
    setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  const handleCreate = async () => {
    if (!ownerId) return setError("กรุณาเลือกผู้โอน");
    if (picked.length === 0) return setError("กรุณาเลือกอุปกรณ์ที่จะโอนอย่างน้อย 1 เครื่อง");
    if (!recipientId) return setError("กรุณาเลือกผู้รับโอน");
    if (!details.trim()) return setError("กรุณาระบุเหตุผลการโอนย้าย");
    setBusy(true);
    setError(null);
    try {
      onCreated(
        await createTransferOnBehalf({
          employee_id: Number(ownerId),
          transfer_to_id: Number(recipientId),
          device_ids: picked,
          details: details.trim(),
        }),
      );
      onClose();
    } catch (err) {
      setError(errorMessage(err, "สร้างใบโอนย้ายไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  // ผู้โอน: พนักงานที่ยังถืออุปกรณ์อยู่ (คนที่ลาออกแล้วขึ้นก่อน)
  const owners = (employees ?? [])
    .filter((e) => e.device_count > 0)
    .sort(
      (a, b) =>
        Number(a.status === "ACTIVE") - Number(b.status === "ACTIVE") ||
        a.employee_code.localeCompare(b.employee_code),
    );

  return (
    <ConfirmDialog
      tone="info"
      icon={ArrowRightLeftIcon}
      title="ออกใบโอนย้ายแทนพนักงาน"
      description="สำหรับผู้ถือเครื่องที่ลาออก ย้ายแผนก หรือ log in ไม่ได้ ได้ใบโอนย้าย 1 ใบ แล้วทำต่อเหมือนใบปกติ: ออกใบ → พิมพ์ให้ผู้โอน ผู้รับ และ IT เซ็น → อัปโหลดใบที่เซ็น → อนุมัติ (ระบบย้ายเครื่องไปอยู่กับผู้รับทันที)"
      error={error}
      confirmLabel="สร้างใบโอนย้าย"
      busyLabel="กำลังสร้าง..."
      cancelLabel="ปิด"
      busy={busy}
      wide
      onConfirm={handleCreate}
      onClose={() => !busy && onClose()}
    >
      <div className="mt-4 space-y-4 text-left">
        <Field label="ผู้โอน (ผู้ถือเครื่องตอนนี้)" required>
          <SelectInput
            value={ownerId}
            onChange={(e) => pickOwner(e.target.value)}
            placeholder={employees === null ? "กำลังโหลด..." : "- เลือกพนักงานที่ถืออุปกรณ์อยู่ -"}
            options={owners.map((e) => ({
              value: String(e.id),
              label: `${e.employee_code} · ${e.first_name} ${e.last_name}${
                e.status === "INACTIVE" ? " (ลาออก)" : ""
              } · ${e.device_count} เครื่อง`,
            }))}
          />
        </Field>

        {ownerId &&
          (devices === null ? (
            <p className="text-xs text-muted-foreground">กำลังโหลดอุปกรณ์...</p>
          ) : (
            <TransferFields
              devices={devices.map((d) => ({
                id: d.device_id,
                label: [
                  d.asset_code,
                  d.device_type,
                  d.device_name,
                  d.serial_number && `S/N ${d.serial_number}`,
                ]
                  .filter(Boolean)
                  .join(" · "),
                // ใบค้างอื่น ๆ (คืน/อัพเกรด/โอนย้าย) API ตรวจและแจ้งเหตุผลตอนสร้าง
                lock: transferLock(d),
              }))}
              picked={picked}
              onToggle={toggle}
              recipients={employees && recipientOptions(employees, Number(ownerId))}
              recipientId={recipientId}
              onRecipient={setRecipientId}
            />
          ))}

        <Field label="เหตุผลการโอนย้าย" required>
          <input
            maxLength={200}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="เช่น ผู้ถือลาออก ส่งมอบเครื่องให้คนที่มาแทน"
            className={inputClass("sm")}
          />
        </Field>
      </div>
    </ConfirmDialog>
  );
}
