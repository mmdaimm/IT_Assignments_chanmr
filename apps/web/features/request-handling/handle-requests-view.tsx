"use client";

import { useMemo, Fragment, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  SIGNED_DOC_ACCEPT,
  SIGNED_DOC_MAX_MB,
  acceptRepair,
  issueDeviceRequest,
  uploadSignedDocument,
  reviewDeviceRequest,
  requestReupload,
  signedDocumentUrl,
  revokeDeviceRequest,
  waiveRequestDocs,
  type Accessory,
  type Device,
  type DeviceRequest,
  type DueExtension,
  type ReceiptInput,
  type ReceiptResult,
  type RequestStatus,
  type RequestType,
  type ReviewStatus,
  type SettingCategory,
  type SettingOption,
  type SpecField,
  type UpgradeDevice,
  isManualUpgradeDevice,
  requestDeviceIds,
  transferToText,
  upgradeDeviceText,
} from "@/lib/api";
import {
  ACCESSORIES,
  RECEIPT_RESULTS,
  REQUEST_TYPE_LABEL,
  approvalDisplay,
  docName,
  docStatusLabel,
  docStatusOf,
  isRepair,
  docsAllowPairing,
  hasMonitor,
  hasReceipt,
  hasSpecs,
  specOptionValues,
} from "@/lib/constants";
import { errorMessage } from "@/lib/utils";
import { ConfirmDialog, DialogSubject } from "@/components/ui/confirm-dialog";
import { Field, TextInput, inputClass } from "@/components/ui/form-fields";
import { ALL, useRefreshOnReturn, useServerState, useTableList } from "@/hooks";
import { downloadXlsx, oldestFirst } from "@/lib/xlsx";
import { REQUEST_EXPORT_COLUMNS } from "@/lib/export-columns";
import {
  AlertTriangleIcon,
  ArrowRightLeftIcon,
  CheckCircleIcon,
  EyeIcon,
  FileTextIcon,
  PencilIcon,
  PlusIcon,
  PrinterIcon,
  SettingsIcon,
  UploadIcon,
  Undo2Icon,
  XIcon,
} from "@/components/ui/icons";
import {
  FilterToolbarCard,
  TableCardShell,
} from "@/components/ui/management-views";
import { formatDate } from "@/features/requests/format";
import {
  DevicePicker,
  deviceLabel,
  deviceSpec,
} from "@/features/request-handling/device-picker";
import { DocsWaivedInfo, ReviewInfo } from "@/features/requests/review-info";
import { RequestDocModal } from "@/features/requests/request-doc-modal";
import { ReturnOnBehalfDialog } from "@/features/request-handling/return-on-behalf-dialog";
import { ExtraDevicesFields } from "@/features/request-handling/extra-devices-fields";
import { TransferOnBehalfDialog } from "@/features/request-handling/transfer-on-behalf-dialog";
import {
  ExtensionReviewDialog,
  ExtensionRow,
  extensionDeviceText,
} from "@/features/request-handling/extension-requests";
import {
  DocStatusPill,
  StepBar,
  TypeBadge,
  btnIcon,
  btnIconDanger,
  btnIconDisabled,
  btnIconWarn,
  btnOutline,
  btnOutlineDanger,
  btnPrimary,
  btnSuccess,
  theadRow,
} from "@/features/requests/request-table-ui";

/* ========================================================================== */
/* หน้าจัดการใบเบิกอุปกรณ์ (ฝ่าย IT)                                               */
/* 1. ผู้ขอส่งคำขอ → IT หาอุปกรณ์แล้ว "ออกใบเบิก" (ใส่รายละเอียดอุปกรณ์ ยังไม่อนุมัติ)      */
/* 2. ผู้ขอพิมพ์ใบเบิกไปเซ็นแล้วอัปโหลดกลับ                                           */
/* 3. IT พิมพ์ใบเบิก (ระบบใส่วันที่ส่งมอบเป็นวันที่พิมพ์) เซ็นส่งมอบ แล้วกดอนุมัติ           */
/* - ไม่อนุมัติได้ทุกเมื่อที่ยังรออนุมัติ (ต้องมีเหตุผล) ผู้ขอยกเลิกเองได้ช่วงนี้              */
/* - ใบเบิก/ยืมที่อนุมัติแล้วแต่ยังไม่จับคู่ IT ยกเลิกได้ (ต้องมีเหตุผล) เครื่องที่จองไว้กลับมาว่าง     */
/* - ใบเก่าที่อนุมัติแล้วแต่เอกสารที่เซ็นไม่ครบ IT ปิดใบได้ (ต้องมีเหตุผล) เพื่อให้จับคู่เครื่องนั้นได้   */
/* - ใบยืม: เหมือนใบเบิก (เลือกอุปกรณ์จากคลัง) อนุมัติแล้วไปรอจับคู่ พร้อมกำหนดคืน            */
/* - ใบคืน: เครื่องที่ผู้ขอถืออยู่ IT กรอกผลการรับมอบ/อุปกรณ์เสริมที่ได้รับคืน                  */
/*   อนุมัติแล้วไปรอที่หน้าจับคู่ให้กดบันทึกคืน                                               */
/* - ใบโอนย้าย: เครื่องที่ผู้โอนถืออยู่ IT กรอกผลการตรวจ/หมายเหตุ IT อัปโหลดใบที่เซ็นแทนได้       */
/*   อนุมัติแล้วระบบย้ายเครื่องไปอยู่กับผู้รับทันที (ไม่ต้องจับคู่)                                */
/* ========================================================================== */

/** ตัวกรองประเภทใบ (รวมประเภทที่ปิดรับคำขอใหม่แล้ว เพราะอาจมีใบเก่าอยู่) + คำขอขยายเวลายืม */
const EXTENSION_FILTER = "EXTENSION";
const REQUEST_TYPE_FILTER = [
  ...(Object.keys(REQUEST_TYPE_LABEL) as RequestType[]).map((t) => ({
    value: t,
    label: `ขอ${REQUEST_TYPE_LABEL[t]}`,
  })),
  { value: EXTENSION_FILTER, label: "ขอขยายเวลายืม" },
];

/** แถวในตาราง: ใบขอ หรือคำขอขยายเวลายืม (ext) */
type ExtRow = DueExtension & { ext: true };
type Row = DeviceRequest | ExtRow;
const isExt = (x: Row): x is ExtRow => "ext" in x;

/** รออนุมัติขึ้นก่อน ใบที่ยกเลิกอยู่ท้ายสุด */
const APPROVAL_ORDER: Record<RequestStatus, number> = {
  PENDING: 0,
  APPROVED: 1,
  REJECTED: 2,
  CANCELLED: 3,
};

const REVIEW: Record<
  ReviewStatus,
  {
    tone: "success" | "warning";
    title: string;
    confirm: string;
    busy: string;
    noteRequired: boolean;
  }
> = {
  APPROVED: {
    tone: "success",
    title: "อนุมัติ{doc}นี้?",
    confirm: "อนุมัติ",
    busy: "กำลังอนุมัติ...",
    noteRequired: false,
  },
  REJECTED: {
    tone: "warning",
    title: "ไม่อนุมัติ{doc}นี้?",
    confirm: "ไม่อนุมัติ",
    busy: "กำลังบันทึก...",
    noteRequired: true,
  },
};

/** ช่องสเปคที่แก้ได้ตอนอนุมัติใบอัพเกรด (ตัวเลือกจากหน้า Setting พิมพ์ค่าใหม่เองได้) */
const SPEC_ROWS: {
  key: SpecField;
  label: string;
  category: SettingCategory;
}[] = [
  { key: "cpu", label: "CPU", category: "CPU" },
  { key: "ram", label: "RAM", category: "RAM" },
  { key: "hdd", label: "Harddisk", category: "HDD" },
  { key: "vga", label: "VGA", category: "VGA" },
  { key: "monitor", label: "Monitor", category: "MONITOR" },
];

/** ใบเบิก/ยืมที่อนุมัติแล้วและจองเครื่องในคลังไว้ แต่ยังไม่จับคู่ (docs_locked = จับคู่แล้ว) */
const awaitingPairing = (r: DeviceRequest) =>
  r.status === "APPROVED" && !!r.receipt_device_id && !r.docs_locked;

/** ใบเก่าที่อนุมัติแล้วแต่ใบเบิก/ใบรับที่เซ็นยังไม่ครบ และ IT ยังไม่ปิดใบ */
const docsMissing = (r: DeviceRequest) =>
  r.status === "APPROVED" && !docsAllowPairing(r);

/**
 * ใบที่เสร็จสิ้นแล้ว: เบิก/ยืมจับคู่แล้ว · คืนบันทึกคืนแล้ว · อัพเกรดอนุมัติแล้ว · ไม่อนุมัติ/ยกเลิก
 * ใบเก่าที่ไม่ได้เลือกเครื่องจากคลังและเอกสารยังไม่ครบ = ยังไม่จบ (รอเอกสารหรือให้ IT ปิดใบ)
 */
const isDone = (r: DeviceRequest) =>
  r.status === "REJECTED" ||
  r.status === "CANCELLED" ||
  (r.docs_locked && (!!r.receipt_device_id || !docsMissing(r)));

/** ขั้นตอนของใบ ใช้กับการ์ดสรุปด้านบน (กดเพื่อกรอง) */
type Stage = "ISSUE" | "SIGN" | "APPROVE" | "AFTER" | "DONE" | "REJECTED" | "CANCELLED";
const stageOf = (r: DeviceRequest): Stage => {
  if (r.status === "CANCELLED") return "CANCELLED";
  if (r.status === "REJECTED") return "REJECTED";
  // แจ้งซ่อม: ยังไม่รับเรื่อง = รอ IT (ช่องเดียวกับรอออกใบ) · รับเรื่องแล้ว = รอปิดงาน (ช่องเดียวกับรออนุมัติ)
  if (isRepair(r) && r.status === "PENDING") return r.repair_accepted_at ? "APPROVE" : "ISSUE";
  if (r.status === "PENDING") return !r.issued_at ? "ISSUE" : r.has_signed ? "APPROVE" : "SIGN";
  return isDone(r) ? "DONE" : "AFTER";
};
type StageCard = { key: Stage; label: string; hint: string; dot: string; owner?: "IT" | "ผู้ขอ" };
const OPEN_STAGES: StageCard[] = [
  { key: "ISSUE", label: "รอออกใบ / รับเรื่อง", hint: "ออกใบให้ผู้ขอ · รับเรื่องแจ้งซ่อม", dot: "bg-orange-500", owner: "IT" },
  { key: "SIGN", label: "รอผู้ขอเซ็น", hint: "ผู้ขอพิมพ์ไปเซ็นแล้วอัปโหลดกลับ", dot: "bg-amber-500", owner: "ผู้ขอ" },
  { key: "APPROVE", label: "รออนุมัติ / กำลังซ่อม", hint: "ตรวจใบที่เซ็นแล้วอนุมัติ · ซ่อมแล้วปิดงาน", dot: "bg-sky-500", owner: "IT" },
  { key: "AFTER", label: "อนุมัติแล้ว รอปิดงาน", hint: "รอจับคู่อุปกรณ์ / บันทึกรับคืน", dot: "bg-violet-500", owner: "IT" },
];
const DONE_STAGES: StageCard[] = [
  { key: "DONE", label: "เสร็จสมบูรณ์", hint: "จับคู่ / รับคืน / อัพเกรด / ซ่อมเรียบร้อย", dot: "bg-emerald-500" },
  { key: "REJECTED", label: "ไม่อนุมัติ", hint: "IT ไม่อนุมัติ พร้อมเหตุผล", dot: "bg-rose-500" },
  { key: "CANCELLED", label: "ยกเลิก", hint: "ผู้ขอยกเลิก หรือ IT ยกเลิกก่อนจับคู่", dot: "bg-slate-400" },
];

/** ใบค้างตั้งแต่กี่วันขึ้นไปถือว่าค้างนาน (ขึ้นสีเตือน และกรองดูได้) */
const STALE_DAYS = 3;

/** วันนี้ตามเวลาไทย (เหมือนกันทั้งตอน render บน server และในเบราว์เซอร์) */
const thaiToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

/** ใบที่ยังไม่จบ: รอใคร ทำอะไร ตั้งแต่เมื่อไร (จบแล้ว = null) */
const waitingOf = (
  r: DeviceRequest,
): { who: "IT" | "ผู้ขอ"; what: string; since: string } | null => {
  if (isDone(r)) return null;
  if (isRepair(r) && r.status === "PENDING") {
    return r.repair_accepted_at
      ? { who: "IT", what: "ซ่อมและปิดงาน", since: r.repair_accepted_at }
      : { who: "IT", what: "รับเรื่องซ่อม", since: r.created_at };
  }
  if (r.status === "PENDING") {
    if (!r.issued_at) return { who: "IT", what: `ออก${docName(r)}`, since: r.created_at };
    // ใบที่ IT ออกแทน: IT เป็นคนให้พนักงานเซ็นแล้วอัปโหลดเอง
    if (!r.has_signed && r.on_behalf_by_name) {
      return { who: "IT", what: "ให้พนักงานเซ็นแล้วอัปโหลด", since: r.reupload_at ?? r.issued_at };
    }
    if (!r.has_signed) {
      return r.reupload_at
        ? { who: "ผู้ขอ", what: "อัปโหลดใหม่", since: r.reupload_at }
        : { who: "ผู้ขอ", what: "เซ็นและอัปโหลด", since: r.issued_at };
    }
    return { who: "IT", what: "ตรวจและอนุมัติ", since: r.signed_uploaded_at ?? r.issued_at };
  }
  const since = r.reviewed_at ?? r.created_at;
  if (docsMissing(r)) return { who: "ผู้ขอ", what: "ส่งใบรับที่เซ็น", since };
  if (r.request_type === "RETURN") return { who: "IT", what: "บันทึกรับคืน", since };
  return { who: "IT", what: "จับคู่อุปกรณ์", since };
};

/** จำนวนวันจากวันที่ (YYYY-MM-DD ...) ถึงวันนี้ */
const daysSince = (since: string) => {
  const [y, m, d] = since.slice(0, 10).split("-").map(Number);
  const [ty, tm, td] = thaiToday().split("-").map(Number);
  return Math.max(0, Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 864e5));
};

/** คำขอขยายเวลา: รอ IT พิจารณาตั้งแต่วันที่ขอ · ใบขอ: ตาม waitingOf */
const rowWaiting = (x: Row) =>
  isExt(x)
    ? x.status === "PENDING"
      ? { who: "IT" as const, what: "พิจารณาขยายเวลา", since: x.created_at }
      : null
    : waitingOf(x);
const rowDone = (x: Row) => (isExt(x) ? x.status !== "PENDING" : isDone(x));
/** คำขอขยายเวลาที่รอ = ช่องรออนุมัติ · จบแล้ว = ช่องตามผล */
const rowStage = (x: Row): Stage =>
  isExt(x)
    ? x.status === "PENDING"
      ? "APPROVE"
      : x.status === "APPROVED"
        ? "DONE"
        : x.status
    : stageOf(x);

const isStale = (x: Row) => {
  const w = rowWaiting(x);
  return !!w && daysSince(w.since) >= STALE_DAYS;
};

const staleStyle = (days: number) =>
  days >= STALE_DAYS * 2
    ? "text-rose-600 dark:text-rose-400"
    : days >= STALE_DAYS
      ? "text-amber-600 dark:text-amber-400"
      : "text-muted-foreground";

/** งานที่ต้องกรอกเหตุผลกับใบที่อนุมัติแล้ว: ยกเลิกใบที่ยังไม่จับคู่ / ปิดใบเก่าที่เอกสารไม่ครบ */
type ReasonKind = "revoke" | "waive" | "reupload";
const REASON: Record<
  ReasonKind,
  {
    send: (id: number, note: string) => Promise<DeviceRequest>;
    title: string;
    note: string;
    confirm: string;
    busy: string;
    placeholder: string;
  }
> = {
  revoke: {
    send: revokeDeviceRequest,
    title: "ยกเลิก{doc}ที่อนุมัติแล้ว?",
    note: "ใบนี้จะออกจากรายการรอจับคู่ และเครื่องที่จองไว้จะเลือกให้ใบอื่นได้ ยกเลิกแล้วย้อนกลับไม่ได้ ผู้ขอต้องส่งคำขอใหม่",
    confirm: "ยกเลิก{doc}",
    busy: "กำลังยกเลิก...",
    placeholder: "เช่น เครื่องเสียก่อนส่งมอบ (ผู้ขอจะเห็นเหตุผลนี้)",
  },
  waive: {
    send: waiveRequestDocs,
    title: "ปิดใบเก่าโดยไม่ต้องมีเอกสาร?",
    note: "ใช้กับใบเก่าที่ไม่มีใบที่เซ็นแล้ว เช่น กระดาษหาย ปิดแล้วจะจับคู่เครื่องในใบนี้ให้ผู้ขอได้ ระบบเก็บชื่อคุณและเหตุผลไว้ และย้อนกลับไม่ได้",
    confirm: "ปิดใบ",
    busy: "กำลังบันทึก...",
    placeholder: "เช่น ใบรับฉบับกระดาษหาย (ผู้ขอจะเห็นเหตุผลนี้)",
  },
  reupload: {
    send: requestReupload,
    title: "ขอให้ผู้ขออัปโหลด{doc}ที่เซ็นใหม่?",
    note: "ไฟล์ที่อัปโหลดไว้จะถูกลบ ใบกลับไปที่ขั้น \"รอผู้ขอเซ็น\" ในใบเดิม (เลขที่เอกสารเดิม) ผู้ขอจะเห็นเหตุผลและอัปโหลดใหม่ได้ทันที",
    confirm: "ขอให้อัปโหลดใหม่",
    busy: "กำลังบันทึก...",
    placeholder: "เช่น ไฟล์ไม่มีลายเซ็น / ภาพไม่ชัด / อัปโหลดผิดใบ (ผู้ขอจะเห็นเหตุผลนี้)",
  },
};

type SpecForm = Record<SpecField, string>;

/** ช่องสเปคที่แสดงตามประเภทเครื่อง (เหมือนฟอร์มอุปกรณ์) หรือช่องที่มีค่าบันทึกไว้แล้ว */
const specRowsFor = (settings: SettingOption[], d: UpgradeDevice) =>
  SPEC_ROWS.filter(({ key }) =>
    d[key]
      ? true
      : key === "monitor"
        ? hasMonitor(d.device_type)
        : hasSpecs(settings, d.device_type),
  );

type ReceiptForm = Record<keyof ReceiptInput, string>;

const EMPTY_RECEIPT: ReceiptForm = {
  receipt_device_name: "",
  receipt_brand: "",
  receipt_model: "",
  receipt_serial: "",
  receipt_code: "",
  receipt_spec: "",
  receipt_upgrade_items: "",
};

/** ช่องรายละเอียดอุปกรณ์ในใบเบิก ความยาวตรงกับ API */
const DEVICE_FIELDS: {
  key: keyof ReceiptInput;
  label: string;
  max: number;
  placeholder?: string;
  wide?: boolean;
}[] = [
  {
    key: "receipt_device_name",
    label: "ชื่ออุปกรณ์",
    max: 150,
    placeholder: "กดเพื่อเลือกอุปกรณ์ที่ว่าง หรือพิมพ์ชื่อเอง",
    wide: true,
  },
  { key: "receipt_brand", label: "ยี่ห้อ", max: 100 },
  { key: "receipt_model", label: "รุ่น", max: 100 },
  { key: "receipt_serial", label: "S/N / S/T", max: 100 },
  { key: "receipt_code", label: "CODE", max: 100 },
  {
    key: "receipt_spec",
    label: "สเปคเครื่อง",
    max: 255,
    placeholder: "เช่น Intel Core i7-12700F, RAM 32 GB, SSD 512 GB",
    wide: true,
  },
];

const UPGRADE_ITEMS_MAX = 300;

/** คำขอ เช่น "ขอเบิก Notebook" (ใบรุ่นเก่ามีจำนวนต่อท้าย) */
const requestSummary = (r: DeviceRequest) =>
  `ขอ${REQUEST_TYPE_LABEL[r.request_type]} ${r.device_type}${r.quantity ? ` × ${r.quantity}` : ""}`;

/** ใบที่เป็นเครื่องที่ผู้ขอถืออยู่ (ไม่เลือกอุปกรณ์จากคลัง) */
const isHeldDeviceRequest = (r: Pick<DeviceRequest, "request_type">) =>
  r.request_type === "UPGRADE" || r.request_type === "RETURN" || r.request_type === "TRANSFER";

const isTransfer = (r: Pick<DeviceRequest, "request_type">) => r.request_type === "TRANSFER";

/** เครื่องในใบโอนย้าย เช่น "NB-0001 Dell Latitude, MS-0003 Logitech M90" */
const transferDevicesText = (r: DeviceRequest) =>
  (r.transfer_items ?? [])
    .map((i) => [i.code, i.device_name].filter(Boolean).join(" "))
    .join(", ");

export function HandleRequestsView({
  requests,
  extensions,
  freeDevices,
  settings,
  returnForId,
}: {
  requests: DeviceRequest[];
  /** คำขอขยายเวลายืม (รอ IT อยู่ในชุดรอดำเนินการ ที่จบแล้วอยู่ในชุดเสร็จสิ้น) */
  extensions: DueExtension[];
  /** อุปกรณ์ว่างในคลัง ให้เลือกใส่ใบเบิกตอนออกใบ */
  freeDevices: Device[];
  /** ตัวเลือกสเปค (CPU/RAM/...) ตอนอนุมัติใบอัพเกรด */
  settings: SettingOption[];
  /** มาจากหน้าพนักงาน: เปิดหน้าต่างออกใบคืนแทนพนักงานคนนี้ทันที */
  returnForId?: number;
}) {
  const [items, setItems] = useServerState(requests);
  const [extItems, setExtItems] = useServerState(extensions);
  const rows = useMemo<Row[]>(
    () => [...items, ...extItems.map((x) => ({ ...x, ext: true as const }))],
    [items, extItems],
  );
  const [extReviewing, setExtReviewing] = useState<{
    x: DueExtension;
    status: "APPROVED" | "REJECTED";
  } | null>(null);
  useRefreshOnReturn();
  const router = useRouter();
  // ตารางแสดงทีละชุด: รอดำเนินการ (ค่าเริ่มต้น) หรือเสร็จสิ้น (จับคู่แล้ว/ไม่อนุมัติ/ยกเลิก)
  const [showHistory, setShowHistory] = useState(false);
  // เฉพาะใบที่ค้างนาน (ชุดรอดำเนินการเท่านั้น)
  const [onlyStale, setOnlyStale] = useState(false);
  const waiting = useMemo(() => {
    const open = rows.filter((r) => !rowDone(r));
    return {
      it: open.filter((r) => rowWaiting(r)?.who === "IT").length,
      requester: open.filter((r) => rowWaiting(r)?.who === "ผู้ขอ").length,
      stale: open.filter(isStale).length,
    };
  }, [rows]);
  const visible = useMemo(
    () =>
      rows.filter(
        (r) => rowDone(r) === showHistory && (showHistory || !onlyStale || isStale(r)),
      ),
    [rows, showHistory, onlyStale],
  );
  const list = useTableList<Row>(visible, {
    searchText: (r) => isExt(r) ? [
      "ขยายเวลายืม",
      r.employee_name,
      r.employee_code,
      r.department,
      extensionDeviceText(r),
      r.reason,
    ] : [
      r.request_no,
      r.requester_name,
      r.employee_code,
      r.department,
      r.device_type,
      upgradeDeviceText(r.upgrade_device),
      r.transfer_to_name,
      r.transfer_to_code,
      transferDevicesText(r),
      REQUEST_TYPE_LABEL[r.request_type],
      r.details,
      r.programs,
    ],
    filter1: (r, type) => (isExt(r) ? type === EXTENSION_FILTER : r.request_type === type),
    // ขั้นตอนกรองจากการ์ดสรุปด้านบน ไม่มี dropdown
    filter2: (r, stage) => rowStage(r) === stage,
    sortBy: (r) => [r.created_at, r.id],
    // ประวัติเรียงตามวันที่อย่างเดียว
    groupBy: (r) => (showHistory ? 0 : APPROVAL_ORDER[r.status]),
  });
  const switchView = (history: boolean) => {
    if (history === showHistory) return;
    setShowHistory(history);
    setOnlyStale(false);
    // สถานะที่กรองไว้มักไม่มีในอีกชุด จึงล้างให้ (คำค้นและประเภทใบคงไว้)
    list.applyFilter2(ALL);
  };

  const [reviewing, setReviewing] = useState<{
    request: DeviceRequest;
    status: ReviewStatus;
  } | null>(null);
  // ใบที่กำลังออก/แก้รายละเอียดใบเบิก
  const [issuing, setIssuing] = useState<DeviceRequest | null>(null);
  const [note, setNote] = useState("");
  const [receipt, setReceipt] = useState<ReceiptForm>(EMPTY_RECEIPT);
  // อุปกรณ์ในคลังที่เลือกใส่ใบเบิก (null = พิมพ์เอง)
  const [receiptDevice, setReceiptDevice] = useState<Device | null>(null);
  // ใบที่ขอหลายเครื่อง: เครื่องที่ 2..N ที่เลือกจากคลัง (null = ยังไม่เลือก)
  const [extraDevices, setExtraDevices] = useState<(Device | null)[]>([]);
  // อุปกรณ์เสริมที่ส่งมอบพร้อมเครื่อง
  const [accessories, setAccessories] = useState<Accessory[]>([]);
  // ใบคืน: ผลการรับมอบ (null = เว้นให้ติ๊กเองในใบ)
  const [receiptResult, setReceiptResult] = useState<ReceiptResult | null>(
    null,
  );
  // หน้าต่างกรอกเหตุผล: ยกเลิกใบที่ยังไม่จับคู่ / ปิดใบเก่าที่เอกสารไม่ครบ
  const [reasoning, setReasoning] = useState<{
    kind: ReasonKind;
    request: DeviceRequest;
  } | null>(null);
  // ใบที่เปิดดูใน lightbox (พิมพ์จากหน้าต่างนั้นได้)
  const [viewing, setViewing] = useState<DeviceRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // ออกใบคืนแทนพนักงาน (ลาออก / log in ไม่ได้)
  const [onBehalfOpen, setOnBehalfOpen] = useState(returnForId !== undefined);
  // ออกใบโอนย้ายแทนผู้ถือเครื่อง
  const [transferOpen, setTransferOpen] = useState(false);
  // IT อัปโหลดใบที่พนักงานเซ็นแทน (ใบที่ IT ออกแทน)
  const [uploading, setUploading] = useState<DeviceRequest | null>(null);
  const [file, setFile] = useState<File | null>(null);
  // รับเรื่องแจ้งซ่อม: เปลี่ยนเครื่องเป็นส่งซ่อมด้วยไหม
  const [accepting, setAccepting] = useState<DeviceRequest | null>(null);
  const [markRepairOnAccept, setMarkRepairOnAccept] = useState(true);
  // ปิดใบแจ้งซ่อม: เครื่องกลับมาพร้อมใช้
  const [deviceAvailable, setDeviceAvailable] = useState(true);

  // อนุมัติใบอัพเกรดที่เลือกเครื่องจากรายชื่อ: แก้สเปคเครื่องได้ (เติมค่าปัจจุบันไว้ให้)
  const [specs, setSpecs] = useState<SpecForm | null>(null);
  const specDevice =
    reviewing?.status === "APPROVED" &&
    reviewing.request.request_type === "UPGRADE" &&
    reviewing.request.upgrade_device?.id != null
      ? reviewing.request.upgrade_device
      : null;
  const specRows = specDevice ? specRowsFor(settings, specDevice) : [];

  // อนุมัติใบคืน: บันทึกรับคืนเลย (ค่าเริ่มต้น) และส่งซ่อม (ติ๊กให้ถ้าผลรับมอบพบปัญหา)
  const [returnNow, setReturnNow] = useState(true);
  const [returnedAt, setReturnedAt] = useState("");
  const [markRepair, setMarkRepair] = useState(false);

  const openReview = (request: DeviceRequest, status: ReviewStatus) => {
    setReviewing({ request, status });
    setReturnNow(true);
    setReturnedAt(thaiToday());
    setMarkRepair(request.receipt_result === "PROBLEM");
    // ไม่รับซ่อม: เครื่องอาจยังใช้งานได้หรือส่งซ่อมข้างนอกต่อ ให้ IT เลือกเอง
    setDeviceAvailable(status === "APPROVED");
    setNote("");
    setError(null);
    const d = request.upgrade_device;
    setSpecs(
      d
        ? (Object.fromEntries(
            SPEC_ROWS.map(({ key }) => [key, d[key] ?? ""]),
          ) as SpecForm)
        : null,
    );
  };

  const openIssue = (request: DeviceRequest) => {
    setIssuing(request);
    setError(null);
    // ขอหลายเครื่อง (เบิก/ยืม): ช่องเลือกเครื่องที่ 2..N ตั้งต้นจากที่เลือกไว้ตอนออกใบครั้งก่อน
    const extraCount = isHeldDeviceRequest(request) ? 0 : Math.max(0, (request.quantity ?? 1) - 1);
    setExtraDevices(
      Array.from({ length: extraCount }, (_, i) => {
        const item = request.receipt_items?.find((x) => x.item_no === i + 2);
        return (item && freeDevices.find((d) => d.id === item.device_id)) ?? null;
      }),
    );
    setAccessories(request.receipt_accessories ?? []);
    setReceiptResult(request.receipt_result ?? null);
    if (request.issued_at) {
      // แก้ใบที่ออกแล้ว: ตั้งต้นจากรายละเอียดเดิม
      setReceipt(
        Object.fromEntries(
          Object.keys(EMPTY_RECEIPT).map((k) => [
            k,
            request[k as keyof ReceiptInput] ?? "",
          ]),
        ) as ReceiptForm,
      );
      setReceiptDevice(
        freeDevices.find((d) => d.id === request.receipt_device_id) ?? null,
      );
      return;
    }
    // ใบอัพเกรด: ตั้งต้นรายละเอียดการรับมอบจากรายละเอียดที่ผู้ขอกรอก และ S/N จากเครื่องที่ขออัพเกรด IT แก้ได้
    setReceiptDevice(null);
    const upgrade = request.request_type === "UPGRADE";
    if (request.request_type === "RETURN") {
      // ใบคืน: ตั้งต้นจากเครื่องที่ผู้ขอเลือกคืน IT แก้ได้
      const d = request.upgrade_device;
      setReceipt({
        ...EMPTY_RECEIPT,
        receipt_device_name: (d?.device_name ?? "").slice(0, 150),
        receipt_serial: (d?.serial_number ?? "").slice(0, 100),
      });
      return;
    }
    setReceipt({
      ...EMPTY_RECEIPT,
      receipt_upgrade_items: upgrade
        ? (request.details ?? "").slice(0, UPGRADE_ITEMS_MAX)
        : "",
      receipt_serial: upgrade
        ? (request.upgrade_device?.serial_number ?? "").slice(0, 100)
        : "",
    });
  };

  // อุปกรณ์ที่ใบอื่นจองไว้ (รออนุมัติ หรืออนุมัติแล้วรอจับคู่) เตือนตอนเลือกซ้ำ ใบที่จับคู่ไปแล้วไม่นับ
  const takenBy = new Map(
    items
      .filter(
        (r) =>
          (r.status === "PENDING" || awaitingPairing(r)) &&
          r.receipt_device_id &&
          r.id !== issuing?.id,
      )
      .flatMap((r) => requestDeviceIds(r).map((id) => [id, r.request_no] as const)),
  );

  const saved = (updated: DeviceRequest) =>
    setItems((all) => all.map((r) => (r.id === updated.id ? updated : r)));

  const handleIssue = async () => {
    if (!issuing) return;
    const isUpgrade = issuing.request_type === "UPGRADE";
    const isReturn = issuing.request_type === "RETURN";
    const transfer = isTransfer(issuing);
    const detail = Object.fromEntries(
      Object.entries(receipt).map(([k, v]) => [k, v.trim() || null]),
    ) as ReceiptInput;
    if (isUpgrade && !detail.receipt_upgrade_items) {
      setError("กรุณากรอกรายละเอียดการรับมอบอุปกรณ์");
      return;
    }
    if (!isUpgrade && !transfer && !detail.receipt_device_name) {
      setError("กรุณากรอกชื่ออุปกรณ์");
      return;
    }
    // ขอหลายเครื่อง: ทุกเครื่องต้องเลือกจากคลัง
    if (extraDevices.length > 0 && (!receiptDevice || extraDevices.some((d) => !d))) {
      setError(`ใบนี้ขอ ${extraDevices.length + 1} เครื่อง กรุณาเลือกอุปกรณ์จากคลังให้ครบทุกเครื่อง`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      saved(
        await issueDeviceRequest(issuing.id, {
          ...detail,
          receipt_device_id: isHeldDeviceRequest(issuing)
            ? null
            : (receiptDevice?.id ?? null),
          receipt_items: extraDevices.map((d) => ({ device_id: d!.id })),
          receipt_accessories: accessories,
          receipt_result: isReturn || transfer ? receiptResult : null,
        }),
      );
      setIssuing(null);
    } catch (err) {
      setError(errorMessage(err, "ออกใบไม่สำเร็จ"));
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const approvingReturn =
    reviewing?.status === "APPROVED" && reviewing.request.request_type === "RETURN";

  const handleReview = async () => {
    if (!reviewing) return;
    if (approvingReturn && returnNow && !reviewing.request.return_recorded_at && !returnedAt) {
      setError("กรุณาระบุวันที่รับคืน");
      return;
    }
    const trimmed = note.trim();
    const repairing = isRepair(reviewing.request);
    if ((REVIEW[reviewing.status].noteRequired || repairing) && !trimmed) {
      setError(repairing && reviewing.status === "APPROVED" ? "กรุณาระบุผลการซ่อม" : "กรุณาระบุเหตุผล");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // ส่งเฉพาะช่องที่แก้ (API เทียบกับค่าใน DB อีกครั้งและเก็บประวัติก่อน/หลัง)
      const changed =
        specDevice && specs
          ? specRows.filter(
              ({ key }) => specs[key].trim() !== (specDevice[key] ?? ""),
            )
          : [];
      saved(
        await reviewDeviceRequest(
          reviewing.request.id,
          reviewing.status,
          trimmed || null,
          changed.length > 0
            ? Object.fromEntries(
                changed.map(({ key }) => [key, specs![key].trim() || null]),
              )
            : undefined,
          approvingReturn
            ? {
                ...(returnNow && !reviewing.request.return_recorded_at
                  ? { return_now: true, returned_at: returnedAt }
                  : {}),
                ...(markRepair ? { mark_repair: true } : {}),
              }
            : repairing && deviceAvailable
              ? { device_available: true }
              : undefined,
        ),
      );
      setReviewing(null);
    } catch (err) {
      setError(errorMessage(err, "บันทึกไม่สำเร็จ"));
      // เช่น ใบถูกดำเนินการไปแล้ว (ข้อมูลในหน้าเก่า) โหลดรายการล่าสุดมาแสดง
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const openAccept = (request: DeviceRequest) => {
    setAccepting(request);
    setMarkRepairOnAccept(true);
    setError(null);
  };

  const handleAccept = async () => {
    if (!accepting) return;
    setBusy(true);
    setError(null);
    try {
      saved(await acceptRepair(accepting.id, markRepairOnAccept));
      setAccepting(null);
    } catch (err) {
      setError(errorMessage(err, "รับเรื่องไม่สำเร็จ"));
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const openUpload = (request: DeviceRequest) => {
    setUploading(request);
    setFile(null);
    setError(null);
  };

  // ตรวจชนิด/ขนาดไฟล์ก่อนส่ง (API ตรวจซ้ำอีกชั้น)
  const pickFile = (f: File | null) => {
    setError(null);
    setFile(null);
    if (!f) return;
    if (!SIGNED_DOC_ACCEPT.split(",").includes(f.type)) {
      setError("รองรับเฉพาะไฟล์ PDF, JPG และ PNG เท่านั้น");
      return;
    }
    if (f.size > SIGNED_DOC_MAX_MB * 1024 * 1024) {
      setError(`ไฟล์ใหญ่เกิน ${SIGNED_DOC_MAX_MB} MB`);
      return;
    }
    setFile(f);
  };

  const handleUpload = async () => {
    if (!uploading) return;
    if (!file) {
      setError("กรุณาเลือกไฟล์เอกสารที่เซ็นแล้ว");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      saved(await uploadSignedDocument(uploading.id, file, "signed"));
      setUploading(null);
    } catch (err) {
      setError(errorMessage(err, "อัปโหลดไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  const openReason = (kind: ReasonKind, request: DeviceRequest) => {
    setReasoning({ kind, request });
    setNote("");
    setError(null);
  };

  const handleReason = async () => {
    if (!reasoning) return;
    const reason = note.trim();
    if (!reason) {
      setError("กรุณาระบุเหตุผล");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      saved(await REASON[reasoning.kind].send(reasoning.request.id, reason));
      setReasoning(null);
    } catch (err) {
      setError(errorMessage(err, "บันทึกรายการไม่สำเร็จ"));
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* ภาพรวมตามขั้นตอนของชุดที่แสดงอยู่ กดเพื่อกรอง · ชุดรอดำเนินการมีงานค้างรอใครและใบที่ค้างนาน */}
      <section className="mb-4 overflow-hidden rounded-xl border border-border bg-card shadow-card">
        <div
          className={`grid grid-cols-2 gap-px bg-border ${
            showHistory ? "sm:grid-cols-3" : "lg:grid-cols-4"
          }`}
        >
          {(showHistory ? DONE_STAGES : OPEN_STAGES).map((st) => {
            const n = visible.filter((r) => rowStage(r) === st.key).length;
            const active = list.appliedFilter2 === st.key;
            return (
              <button
                key={st.key}
                type="button"
                aria-pressed={active}
                onClick={() => list.applyFilter2(active ? ALL : st.key)}
                className={`relative bg-card px-5 py-4 text-left transition-colors hover:bg-muted/40 ${
                  active ? "bg-primary/[0.04]" : ""
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <span className={`h-2 w-2 rounded-full ${st.dot}`} />
                    {st.label}
                  </span>
                  {st.owner && (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-2xs font-medium text-muted-foreground">
                      {st.owner}
                    </span>
                  )}
                </span>
                <span
                  className={`mt-1.5 block text-2xl font-bold tabular-nums ${
                    n > 0 ? "text-foreground" : "text-muted-foreground/50"
                  }`}
                >
                  {n}
                </span>
                <span className="block text-2xs text-muted-foreground">{st.hint}</span>
                {active && <span className={`absolute inset-x-0 bottom-0 h-0.5 ${st.dot}`} />}
              </button>
            );
          })}
        </div>
        {!showHistory && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-2.5 text-xs">
            <span className="text-muted-foreground">
              งานค้าง: รอ IT{" "}
              <span className="font-semibold text-foreground">{waiting.it}</span> ใบ · รอผู้ขอ{" "}
              <span className="font-semibold text-foreground">{waiting.requester}</span> ใบ
            </span>
            <button
              type="button"
              aria-pressed={onlyStale}
              onClick={() => setOnlyStale((v) => !v)}
              disabled={waiting.stale === 0 && !onlyStale}
              className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-3 font-medium transition-colors disabled:cursor-default disabled:border-border disabled:text-muted-foreground disabled:hover:bg-transparent ${
                onlyStale
                  ? "border-rose-500 bg-rose-500 text-white"
                  : "border-rose-300 text-rose-600 hover:bg-rose-50 dark:border-rose-500/40 dark:text-rose-400 dark:hover:bg-rose-500/10"
              }`}
            >
              <AlertTriangleIcon size={12} />
              ค้างเกิน {STALE_DAYS} วัน {waiting.stale} ใบ{onlyStale && " ✕"}
            </button>
          </div>
        )}
      </section>

      <FilterToolbarCard
        {...list.toolbar}
        queryPlaceholder="ค้นหา เลขที่เอกสาร ชื่อผู้ขอ รหัสพนักงาน หรืออุปกรณ์"
        filter1DefaultLabel="- ประเภทใบ -"
        filter1Options={REQUEST_TYPE_FILTER}
        onExport={() =>
          downloadXlsx(
            showHistory ? "ใบขออุปกรณ์-เสร็จสิ้น" : "ใบขออุปกรณ์-รอดำเนินการ",
            REQUEST_EXPORT_COLUMNS,
            // คำขอขยายเวลาไม่มีคอลัมน์ใบขอ จึงไม่รวมในไฟล์
            oldestFirst(list.allRows.filter((r): r is DeviceRequest => !isExt(r))),
          )
        }
      />

      <TableCardShell
        {...list.table}
        actions={
          <>
          <div
            role="group"
            aria-label="ชุดคำขอที่แสดง"
            className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5"
          >
            {[false, true].map((history) => {
              const active = showHistory === history;
              return (
                <button
                  key={String(history)}
                  type="button"
                  aria-pressed={active}
                  onClick={() => switchView(history)}
                  className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors ${
                    active
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {history ? "เสร็จสิ้น" : "รอดำเนินการ"}
                  <span
                    className={`rounded-full px-1.5 text-2xs tabular-nums ${
                      active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {rows.filter((r) => rowDone(r) === history).length}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setOnBehalfOpen(true)}
            title="สำหรับพนักงานที่ลาออกหรือ log in ไม่ได้"
            className={`${btnOutline} ml-1`}
          >
            <PlusIcon size={13} />
            ออกใบคืนแทนพนักงาน
          </button>
          <button
            type="button"
            onClick={() => setTransferOpen(true)}
            title="ผู้ถือเครื่องลาออก ย้ายแผนก หรือ log in ไม่ได้"
            className={btnOutline}
          >
            <ArrowRightLeftIcon size={13} />
            ออกใบโอนย้ายแทนพนักงาน
          </button>
        </>
        }
      >
        <table className="w-full min-w-[1100px] text-left text-[13px]">
          <thead>
            <tr className={theadRow}>
              <th className="w-12 px-4 py-3 text-center">No.</th>
              <th className="px-4 py-3">เอกสาร</th>
              <th className="px-4 py-3">ผู้ขอ</th>
              <th className="px-4 py-3">คำขอ</th>
              <th className="px-4 py-3">ความคืบหน้า</th>
              <th className="whitespace-nowrap px-4 py-3">ผลการอนุมัติ</th>
              <th className="px-5 py-3 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {list.rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center">
                  <FileTextIcon size={28} className="mx-auto text-muted-foreground/50" />
                  <p className="mt-2 text-sm font-medium text-foreground">
                    {visible.length > 0
                      ? "ไม่พบใบขอที่ตรงกับเงื่อนไขการค้นหา"
                      : showHistory
                        ? "ยังไม่มีคำขอที่เสร็จสิ้น"
                        : "ไม่มีคำขอที่รอดำเนินการ"}
                  </p>
                  {visible.length > 0 && (
                    <p className="mt-1 text-xs text-muted-foreground">ลองล้างคำค้นหรือตัวกรอง</p>
                  )}
                </td>
              </tr>
            ) : (
              list.rows.map((r, idx) => {
                if (isExt(r)) {
                  const w = rowWaiting(r);
                  const days = w ? daysSince(w.since) : 0;
                  return (
                    <ExtensionRow
                      key={`ext-${r.id}`}
                      x={r}
                      no={list.rowNumber(idx)}
                      waiting={
                        w && (
                          <span className={`font-medium ${staleStyle(days)}`}>
                            รอ{w.who}: {w.what} · {days === 0 ? "วันนี้" : `ค้าง ${days} วัน`}
                          </span>
                        )
                      }
                      onReview={(x, status) => setExtReviewing({ x, status })}
                    />
                  );
                }
                const doc = docStatusOf(r);
                const approval = approvalDisplay(r);
                const wait = waitingOf(r);
                const waitDays = wait ? daysSince(wait.since) : 0;
                const pending = r.status === "PENDING";
                const cancelled = r.status === "CANCELLED";
                const closed = cancelled || r.status === "REJECTED";
                const reupload = pending && !r.has_signed && !!r.reupload_note;
                const legacyReceipt = hasReceipt(r) || r.has_receipt;
                // ใบแจ้งซ่อม: ไม่มีเอกสาร IT รับเรื่องแล้วปิดงาน
                const repair = isRepair(r);
                // ใบที่ IT ออกแทนพนักงาน: IT อัปโหลดใบที่เซ็นเอง
                const onBehalf = !!r.on_behalf_by_name;
                return (
                  <Fragment key={r.id}>
                    <tr
                      className={`align-top transition-colors hover:bg-muted/30 ${
                        reupload ? "" : "border-b border-border/70"
                      } ${cancelled ? "text-muted-foreground" : ""}`}
                    >
                      <td className="px-4 py-4 text-center text-xs tabular-nums text-muted-foreground">
                        {list.rowNumber(idx)}
                      </td>

                      {/* เอกสาร */}
                      <td className="px-4 py-4">
                        {repair ? (
                          <span
                            className={`whitespace-nowrap font-mono text-[13px] font-semibold tracking-tight ${
                              cancelled ? "text-muted-foreground line-through" : "text-foreground"
                            }`}
                          >
                            {r.request_no}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setViewing(r)}
                            title={`ดู/พิมพ์${docName(r)}`}
                            className={`whitespace-nowrap font-mono text-[13px] font-semibold tracking-tight hover:underline ${
                              cancelled ? "text-muted-foreground line-through" : "text-primary"
                            }`}
                          >
                            {r.request_no}
                          </button>
                        )}
                        <span className="mt-1 block whitespace-nowrap text-2xs text-muted-foreground">
                          {repair ? "แจ้งเมื่อ" : "ขอเมื่อ"} {formatDate(r.created_at)}
                        </span>
                      </td>

                      {/* ผู้ขอ */}
                      <td className="px-4 py-4">
                        <span className="block whitespace-nowrap font-medium text-foreground">
                          {r.requester_name}
                        </span>
                        <span className="mt-0.5 block whitespace-nowrap text-2xs text-muted-foreground">
                          {[r.employee_code, r.department].filter(Boolean).join(" · ")}
                        </span>
                        {onBehalf && (
                          <span
                            title={`ออกแทนโดย ${r.on_behalf_by_name}`}
                            className="mt-1 inline-block whitespace-nowrap rounded bg-indigo-500/10 px-1.5 py-0.5 text-2xs font-medium text-indigo-700 dark:text-indigo-300"
                          >
                            IT ออกแทน
                          </span>
                        )}
                      </td>

                      {/* คำขอ */}
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <TypeBadge type={r.request_type} />
                          <span className="whitespace-nowrap font-medium text-foreground">
                            {r.device_type}
                            {r.quantity ? ` × ${r.quantity}` : ""}
                          </span>
                        </div>
                        {isTransfer(r) ? (
                          <>
                            <span className="mt-1 block max-w-64 truncate text-2xs font-medium text-foreground">
                              โอนให้: {transferToText(r)}
                            </span>
                            <span
                              className="mt-0.5 block max-w-64 truncate text-2xs text-muted-foreground"
                              title={transferDevicesText(r)}
                            >
                              เครื่อง: {transferDevicesText(r)}
                            </span>
                          </>
                        ) : (
                          r.upgrade_device && (
                            <span className="mt-1 block max-w-64 truncate text-2xs text-muted-foreground">
                              เครื่อง: {upgradeDeviceText(r.upgrade_device)}
                              {isManualUpgradeDevice(r.upgrade_device) && " (กรอกเอง)"}
                            </span>
                          )
                        )}
                        {r.request_type === "UPGRADE"
                          ? r.issued_at &&
                            r.receipt_upgrade_items && (
                              <span className="mt-0.5 block max-w-64 truncate text-2xs text-muted-foreground">
                                รับมอบ: {r.receipt_upgrade_items}
                              </span>
                            )
                          : (r.receipt_device_name || r.receipt_upgrade_items) && (
                              <span className="mt-0.5 block max-w-64 truncate text-2xs text-muted-foreground">
                                {r.issued_at ? "อุปกรณ์" : "ใบรับ"}:{" "}
                                {r.receipt_device_name ?? r.receipt_upgrade_items}
                              </span>
                            )}
                        {repair && r.details && (
                          <span className="mt-0.5 block max-w-64 truncate text-2xs text-muted-foreground" title={r.details}>
                            อาการ: {r.details}
                          </span>
                        )}
                        {(r.request_type === "BORROW" || r.request_type === "RETURN") &&
                          r.return_due && (
                            <span className="mt-0.5 block text-2xs text-muted-foreground">
                              กำหนดคืน {formatDate(r.return_due)}
                            </span>
                          )}
                      </td>

                      {/* ความคืบหน้า */}
                      <td className="w-64 px-4 py-4">
                        <DocStatusPill doc={doc} label={docStatusLabel(r, doc)} />
                        {!closed && (
                          <StepBar
                            request={r}
                            next={
                              wait && (
                                <span className={`font-medium ${staleStyle(waitDays)}`}>
                                  รอ{wait.who}: {wait.what} ·{" "}
                                  {waitDays === 0 ? "วันนี้" : `ค้าง ${waitDays} วัน`}
                                </span>
                              )
                            }
                          />
                        )}
                        {repair && r.repair_accepted_at && (
                          <span className="mt-1 block whitespace-nowrap text-2xs text-muted-foreground">
                            รับเรื่อง {formatDate(r.repair_accepted_at)}
                            {r.repair_accepted_by_name && ` · ${r.repair_accepted_by_name}`}
                          </span>
                        )}
                        {!cancelled && r.issued_at && (
                          <span className="mt-1 block whitespace-nowrap text-2xs text-muted-foreground">
                            ออกใบ {formatDate(r.issued_at)}
                            {r.issued_by_name && ` · ${r.issued_by_name}`}
                          </span>
                        )}
                        {!cancelled && r.issued_at && (
                          <span className="block whitespace-nowrap text-2xs text-muted-foreground">
                            {r.has_signed
                              ? `แนบ${docName(r)} ${formatDate(r.signed_uploaded_at)}`
                              : `${docName(r)}ที่เซ็น: ยังไม่แนบ`}
                          </span>
                        )}
                        {!cancelled && hasReceipt(r) && (
                          <span className="block whitespace-nowrap text-2xs text-muted-foreground">
                            ใบรับ:{" "}
                            {r.has_receipt ? `แนบ ${formatDate(r.receipt_uploaded_at)}` : "ยังไม่แนบ"}
                          </span>
                        )}
                        <DocsWaivedInfo request={r} />
                      </td>

                      {/* ผลการอนุมัติ */}
                      <td className="min-w-44 max-w-56 px-4 py-4">
                        {approval ? (
                          <span
                            className={`whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-medium ${approval.style}`}
                          >
                            {approval.label}
                          </span>
                        ) : (
                          <span className="text-2xs text-muted-foreground">-</span>
                        )}
                        <ReviewInfo request={r} />
                      </td>

                      {/* จัดการ: ปุ่มหลักตามขั้นตอน + ปุ่มไอคอน (ชี้เพื่อดูคำอธิบาย) */}
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {repair && pending && !r.repair_accepted_at && (
                            <button type="button" onClick={() => openAccept(r)} className={btnPrimary}>
                              <SettingsIcon size={13} />
                              รับเรื่องซ่อม
                            </button>
                          )}
                          {repair && pending && r.repair_accepted_at && (
                            <button
                              type="button"
                              onClick={() => openReview(r, "APPROVED")}
                              className={btnSuccess}
                            >
                              <CheckCircleIcon size={13} />
                              ปิดงานซ่อม
                            </button>
                          )}
                          {!repair && pending && !r.issued_at && (
                            <button type="button" onClick={() => openIssue(r)} className={btnPrimary}>
                              <FileTextIcon size={13} />
                              ออก{docName(r)}
                            </button>
                          )}
                          {/* แก้ใบได้จนกว่าผู้ขอจะอัปโหลดใบที่เซ็น */}
                          {(onBehalf || isTransfer(r)) && pending && r.issued_at && !r.has_signed && (
                            <button type="button" onClick={() => openUpload(r)} className={btnPrimary}>
                              <UploadIcon size={13} />
                              อัปโหลดใบที่เซ็น
                            </button>
                          )}
                          {pending && r.issued_at && !r.has_signed && (
                            <button type="button" onClick={() => openIssue(r)} className={btnOutline}>
                              <PencilIcon size={13} />
                              แก้ไข{docName(r)}
                            </button>
                          )}
                          {pending && r.issued_at && r.has_signed && (
                            <button
                              type="button"
                              onClick={() => openReview(r, "APPROVED")}
                              className={btnSuccess}
                            >
                              <CheckCircleIcon size={13} />
                              อนุมัติ
                            </button>
                          )}
                          {awaitingPairing(r) && (
                            <button
                              type="button"
                              title="อนุมัติแล้วแต่ยังไม่จับคู่อุปกรณ์"
                              onClick={() => openReason("revoke", r)}
                              className={btnOutlineDanger}
                            >
                              <XIcon size={13} />
                              ยกเลิก{docName(r)}
                            </button>
                          )}
                          {docsMissing(r) && (
                            <button
                              type="button"
                              title="ใบเก่าที่ไม่มีเอกสารที่เซ็นแล้ว"
                              onClick={() => openReason("waive", r)}
                              className={btnOutline}
                            >
                              <CheckCircleIcon size={13} />
                              ปิดใบเก่า
                            </button>
                          )}
                          {!repair && (
                            <>
                              {/* ปุ่มเดียว: หน้าต่างเอกสารสลับดูใบจากระบบ/ใบที่เซ็นแล้วได้ (จุดเขียว = มีไฟล์ที่เซ็นแล้ว) */}
                              <button
                                type="button"
                                onClick={() => setViewing(r)}
                                title={
                                  r.has_signed
                                    ? `ดู/พิมพ์${docName(r)} และใบที่เซ็นแล้ว`
                                    : `ดู/พิมพ์${docName(r)} (ยังไม่มีใบที่เซ็นแล้ว)`
                                }
                                aria-label={`ดู${docName(r)} ${r.request_no}`}
                                className={`${btnIcon} relative`}
                              >
                                <FileTextIcon size={15} />
                                {r.has_signed && (
                                  <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-card" />
                                )}
                              </button>
                            </>
                          )}
                          {pending && r.issued_at && r.has_signed && (
                            <button
                              type="button"
                              title="ขอให้อัปโหลดใบที่เซ็นใหม่ (ไฟล์ผิด ภาพไม่ชัด หรือไม่ได้เซ็น)"
                              aria-label="ขอให้อัปโหลดใบที่เซ็นใหม่"
                              onClick={() => openReason("reupload", r)}
                              className={btnIconWarn}
                            >
                              <Undo2Icon size={15} />
                            </button>
                          )}
                          {pending && (
                            <button
                              type="button"
                              title={repair ? "ไม่รับซ่อม" : "ไม่อนุมัติ"}
                              aria-label={`${repair ? "ไม่รับซ่อม" : "ไม่อนุมัติ"} ${r.request_no}`}
                              onClick={() => openReview(r, "REJECTED")}
                              className={btnIconDanger}
                            >
                              <XIcon size={15} />
                            </button>
                          )}
                        </div>
                        {/* ใบรับแบบเดิม (ใบเก่าที่ใช้ใบรับแยก) */}
                        {legacyReceipt && (
                          <div className="mt-1.5 flex items-center justify-end gap-1.5">
                            <span className="text-2xs text-muted-foreground">ใบรับ</span>
                            <Link
                              href={`/request/${r.id}/receipt`}
                              title="พิมพ์ใบรับ"
                              aria-label="พิมพ์ใบรับ"
                              className={btnIcon}
                            >
                              <PrinterIcon size={15} />
                            </Link>
                            <SignedFileIcon
                              href={r.has_receipt ? signedDocumentUrl(r.id, "receipt") : null}
                              label="ใบรับที่เซ็นแล้ว"
                            />
                          </div>
                        )}
                      </td>
                    </tr>
                    {reupload && (
                      <tr className="border-b border-border/70">
                        <td colSpan={7} className="px-5 pb-4 pt-0">
                          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                            <AlertTriangleIcon size={14} className="mt-0.5 shrink-0" />
                            <span>
                              <span className="font-semibold">ขอให้ผู้ขออัปโหลด{docName(r)}ที่เซ็นใหม่</span>
                              {" · "}
                              {r.reupload_note}
                              {r.reupload_by_name && (
                                <span className="text-amber-700/80 dark:text-amber-300/70">
                                  {" "}
                                  ({r.reupload_by_name}
                                  {r.reupload_at && ` · ${formatDate(r.reupload_at)}`})
                                </span>
                              )}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </TableCardShell>

      {extReviewing && (
        <ExtensionReviewDialog
          x={extReviewing.x}
          status={extReviewing.status}
          onDone={(saved) => {
            setExtItems((list) => list.map((x) => (x.id === saved.id ? saved : x)));
            setExtReviewing(null);
            router.refresh();
          }}
          onFailed={() => router.refresh()}
          onClose={() => setExtReviewing(null)}
        />
      )}

      {onBehalfOpen && (
        <ReturnOnBehalfDialog
          initialEmployeeId={returnForId}
          onCreated={(created) => {
            setItems((all) => [...created, ...all]);
            if (showHistory) switchView(false);
          }}
          onClose={() => setOnBehalfOpen(false)}
        />
      )}

      {transferOpen && (
        <TransferOnBehalfDialog
          onCreated={(created) => {
            setItems((all) => [created, ...all]);
            if (showHistory) switchView(false);
          }}
          onClose={() => setTransferOpen(false)}
        />
      )}

      {accepting && (
        <ConfirmDialog
          tone="info"
          icon={SettingsIcon}
          title="รับเรื่องแจ้งซ่อม?"
          subject={
            <DialogSubject
              title={accepting.request_no}
              subtitle={`${accepting.requester_name} · ${accepting.upgrade_device ? upgradeDeviceText(accepting.upgrade_device) : accepting.device_type}`}
            />
          }
          note={accepting.details ? `อาการที่แจ้ง: ${accepting.details}` : undefined}
          error={error}
          confirmLabel="รับเรื่อง"
          busyLabel="กำลังบันทึก..."
          cancelLabel="ปิด"
          busy={busy}
          onConfirm={handleAccept}
          onClose={() => !busy && setAccepting(null)}
        >
          <label className="mt-4 flex cursor-pointer items-start gap-2 rounded-lg border border-border p-3 text-xs text-foreground">
            <input
              type="checkbox"
              checked={markRepairOnAccept}
              onChange={(e) => setMarkRepairOnAccept(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
            />
            <span>
              <span className="font-semibold">เปลี่ยนสถานะเครื่องเป็น &quot;ส่งซ่อม&quot;</span>
              <span className="block text-muted-foreground">
                เช่น รับเครื่องมาซ่อมหรือส่งศูนย์ ไม่ติ๊กถ้าแก้ได้ทันทีโดยไม่ต้องเอาเครื่องไป (ปิดงานแล้วเปลี่ยนกลับเป็นพร้อมใช้ได้)
              </span>
            </span>
          </label>
        </ConfirmDialog>
      )}

      {uploading && (
        <ConfirmDialog
          tone="info"
          icon={UploadIcon}
          title={`อัปโหลด${docName(uploading)}ที่พนักงานเซ็นแล้ว`}
          description={
            isTransfer(uploading)
              ? "อัปโหลดใบโอนย้ายที่ผู้โอน ผู้รับ และ IT เซ็นครบแล้ว อัปโหลดแล้วอนุมัติได้เลย"
              : "ใบนี้ IT ออกแทนพนักงาน จึงอัปโหลดใบที่เซ็นแทนได้ อัปโหลดแล้วอนุมัติได้เลย"
          }
          subject={
            <DialogSubject
              title={uploading.request_no}
              subtitle={`${uploading.requester_name} · ${requestSummary(uploading)}`}
            />
          }
          error={error}
          confirmLabel="อัปโหลด"
          busyLabel="กำลังอัปโหลด..."
          cancelLabel="ปิด"
          busy={busy}
          onConfirm={handleUpload}
          onClose={() => !busy && setUploading(null)}
        >
          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">
              ไฟล์เอกสาร<span className="ml-0.5 text-rose-500">*</span>
            </span>
            <input
              type="file"
              accept={SIGNED_DOC_ACCEPT}
              onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              className="block w-full cursor-pointer rounded-lg border border-border bg-background text-xs text-foreground file:mr-3 file:cursor-pointer file:border-0 file:bg-muted file:px-3 file:py-2.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted/70"
            />
            <span className="mt-1 block text-2xs text-muted-foreground">
              PDF, JPG หรือ PNG ขนาดไม่เกิน {SIGNED_DOC_MAX_MB} MB
              {file && ` · เลือกแล้ว: ${file.name}`}
            </span>
          </label>
        </ConfirmDialog>
      )}

      {viewing && (
        <RequestDocModal request={viewing} fillOnPrint onClose={() => setViewing(null)} />
      )}

      {reviewing && (
        <ConfirmDialog
          tone={REVIEW[reviewing.status].tone}
          title={
            isRepair(reviewing.request)
              ? reviewing.status === "APPROVED"
                ? "ปิดงานซ่อม?"
                : "ไม่รับซ่อม?"
              : REVIEW[reviewing.status].title.replace("{doc}", docName(reviewing.request))
          }
          subject={
            <DialogSubject
              title={reviewing.request.request_no}
              subtitle={`${reviewing.request.requester_name} · ${requestSummary(reviewing.request)}`}
            />
          }
          note={
            isRepair(reviewing.request)
              ? reviewing.status === "APPROVED"
                ? "ผู้แจ้งจะเห็นผลการซ่อมในรายการใบขอของตัวเอง และบันทึกไว้ในประวัติการซ่อมของเครื่อง"
                : "ผู้แจ้งจะเห็นเหตุผลในรายการใบขอของตัวเอง"
              : reviewing.status !== "APPROVED"
              ? undefined
              : reviewing.request.request_type === "UPGRADE"
                ? "ตรวจใบที่ผู้ขอเซ็นแล้ว พิมพ์ใบอัพเกรด และเซ็นส่งมอบก่อนอนุมัติ ใบอัพเกรดไม่ต้องจับคู่ใหม่ (ผู้ขอใช้เครื่องเดิม)"
                : isTransfer(reviewing.request)
                  ? `ตรวจใบที่ผู้โอน ผู้รับ และ IT เซ็นครบแล้วก่อนอนุมัติ อนุมัติแล้วระบบย้ายเครื่อง ${reviewing.request.quantity ?? 0} เครื่องจาก ${reviewing.request.requester_name} ไปอยู่กับ ${transferToText(reviewing.request)} วันนี้ทันที (ไม่ต้องจับคู่) ถ้ามีเครื่องที่ไม่ได้อยู่กับผู้โอนแล้ว จะไม่โอนเลยสักเครื่อง`
                : reviewing.request.request_type === "RETURN"
                  ? reviewing.request.return_recorded_at
                    ? `เครื่องนี้บันทึกคืนแล้วเมื่อ ${formatDate(reviewing.request.return_recorded_at)} อนุมัติแล้วไม่ต้องบันทึกคืนอีก (ใบจะไม่ขึ้นที่หน้าจับคู่อุปกรณ์)`
                    : "กรุณาตรวจสอบใบขอคืนที่ผู้ขอลงนามแล้ว และรับคืนอุปกรณ์ก่อนอนุมัติ หากเลือก \"บันทึกรับคืนเครื่องเลย\" ระบบจะสิ้นสุดการถือครองทันที หากไม่เลือก ใบขอจะไปรอดำเนินการที่หน้าจับคู่อุปกรณ์เพื่อบันทึกการรับคืนภายหลัง"
                  : `ตรวจใบที่ผู้ขอเซ็นแล้ว พิมพ์${docName(reviewing.request)} (ระบบใส่วันที่ส่งมอบเป็นวันที่พิมพ์) และเซ็นส่งมอบก่อนอนุมัติ อนุมัติแล้วใบจะไปรอที่หน้าจับคู่อุปกรณ์${reviewing.request.request_type === "BORROW" ? " (จับคู่แล้วระบบใส่กำหนดคืนตามใบยืมให้)" : ""}`
          }
          error={error}
          confirmLabel={
            isRepair(reviewing.request)
              ? reviewing.status === "APPROVED"
                ? "ปิดงาน"
                : "ไม่รับซ่อม"
              : REVIEW[reviewing.status].confirm
          }
          busyLabel={REVIEW[reviewing.status].busy}
          cancelLabel="ปิด"
          busy={busy}
          onConfirm={handleReview}
          onClose={() => !busy && setReviewing(null)}
        >
          {approvingReturn && (
            <div className="mt-4 space-y-2.5 rounded-lg border border-border p-3 text-xs text-foreground">
              {!reviewing.request.return_recorded_at && (
                <>
                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      checked={returnNow}
                      onChange={(e) => setReturnNow(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                    />
                    <span>
                      <span className="font-semibold">บันทึกรับคืนเครื่องเลย</span>
                      <span className="block text-muted-foreground">
                        ไม่ต้องไปกดบันทึกคืนที่หน้าจับคู่อุปกรณ์อีก
                      </span>
                    </span>
                  </label>
                  {returnNow && (
                    <label className="ml-6 flex items-center gap-2">
                      <span className="shrink-0 text-muted-foreground">วันที่รับคืน</span>
                      <input
                        type="date"
                        value={returnedAt}
                        max={thaiToday()}
                        onChange={(e) => setReturnedAt(e.target.value)}
                        className={`${inputClass("sm")} w-44`}
                      />
                    </label>
                  )}
                </>
              )}
              <label className="flex cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  checked={markRepair}
                  onChange={(e) => setMarkRepair(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                />
                <span>
                  <span className="font-semibold">เปลี่ยนสถานะเครื่องเป็น &quot;ส่งซ่อม&quot;</span>
                  <span className="block text-muted-foreground">
                    {reviewing.request.receipt_result === "PROBLEM"
                      ? "ผลการรับมอบในใบ: พบปัญหา เครื่องจะไม่ถูกเลือกจ่ายต่อจนกว่าจะแก้สถานะกลับ"
                      : "เครื่องเสียหรือต้องตรวจก่อนจ่ายต่อ เครื่องจะไม่ถูกเลือกจ่ายจนกว่าจะแก้สถานะกลับ"}
                  </span>
                </span>
              </label>
            </div>
          )}
          {isRepair(reviewing.request) && reviewing.request.upgrade_device_id && (
            <label className="mt-4 flex cursor-pointer items-start gap-2 rounded-lg border border-border p-3 text-xs text-foreground">
              <input
                type="checkbox"
                checked={deviceAvailable}
                onChange={(e) => setDeviceAvailable(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              />
              <span>
                <span className="font-semibold">เครื่องกลับมาใช้งานได้</span>
                <span className="block text-muted-foreground">
                  ถ้าเครื่องอยู่ในสถานะ &quot;ส่งซ่อม&quot; จะเปลี่ยนกลับเป็นพร้อมใช้ (ไม่ติ๊ก = คงสถานะเดิม)
                </span>
              </span>
            </label>
          )}
          {specDevice && specs && specRows.length > 0 && (
            <SpecUpdateFields
              rows={specRows}
              device={specDevice}
              value={specs}
              settings={settings}
              onChange={(key, v) => setSpecs((s) => s && { ...s, [key]: v })}
            />
          )}
          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">
              {isRepair(reviewing.request) && reviewing.status === "APPROVED"
                ? "ผลการซ่อม"
                : REVIEW[reviewing.status].noteRequired || isRepair(reviewing.request)
                  ? "เหตุผล"
                  : "หมายเหตุ (ถ้ามี)"}
              {(REVIEW[reviewing.status].noteRequired || isRepair(reviewing.request)) && (
                <span className="ml-0.5 text-rose-500">*</span>
              )}
            </span>
            <textarea
              rows={3}
              maxLength={255}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isRepair(reviewing.request) && reviewing.status === "APPROVED"
                  ? "เช่น เปลี่ยนแบตเตอรี่ใหม่ / ลง Windows ใหม่ / ส่งศูนย์เปลี่ยนจอ"
                  : REVIEW[reviewing.status].noteRequired || isRepair(reviewing.request)
                    ? "ผู้ขอจะเห็นเหตุผลนี้ในรายการใบขอของตัวเอง"
                    : "เช่น ส่งมอบอุปกรณ์แล้ว"
              }
              className={`${inputClass("sm")} h-auto py-2 leading-relaxed`}
            />
          </label>
        </ConfirmDialog>
      )}

      {reasoning && (
        <ConfirmDialog
          tone="warning"
          title={REASON[reasoning.kind].title.replace(
            "{doc}",
            docName(reasoning.request),
          )}
          subject={
            <DialogSubject
              title={reasoning.request.request_no}
              subtitle={`${reasoning.request.requester_name} · ${reasoning.request.receipt_device_name ?? requestSummary(reasoning.request)}`}
            />
          }
          note={REASON[reasoning.kind].note}
          error={error}
          confirmLabel={REASON[reasoning.kind].confirm.replace(
            "{doc}",
            docName(reasoning.request),
          )}
          busyLabel={REASON[reasoning.kind].busy}
          cancelLabel="ปิด"
          busy={busy}
          onConfirm={handleReason}
          onClose={() => !busy && setReasoning(null)}
        >
          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">
              เหตุผล<span className="ml-0.5 text-rose-500">*</span>
            </span>
            <textarea
              rows={3}
              maxLength={255}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={REASON[reasoning.kind].placeholder}
              className={`${inputClass("sm")} h-auto py-2 leading-relaxed`}
            />
          </label>
        </ConfirmDialog>
      )}

      {issuing && (
        <ConfirmDialog
          tone="info"
          icon={FileTextIcon}
          title={
            issuing.issued_at
              ? `แก้ไขรายละเอียด${docName(issuing)}`
              : `ออก${docName(issuing)}`
          }
          subject={
            <DialogSubject
              title={issuing.request_no}
              subtitle={`${issuing.requester_name} · ${requestSummary(issuing)}`}
            />
          }
          note={`รายละเอียดนี้พิมพ์ลงส่วนรับมอบของ${docName(issuing)} ผู้ขอพิมพ์ไปเซ็นแล้วอัปโหลดกลับ (ยังไม่อนุมัติ)`}
          error={error}
          confirmLabel={issuing.issued_at ? "บันทึก" : `ออก${docName(issuing)}`}
          busyLabel="กำลังบันทึก..."
          cancelLabel="ปิด"
          busy={busy}
          wide
          onConfirm={handleIssue}
          onClose={() => !busy && setIssuing(null)}
        >
          <ReceiptFields
            kind={
              issuing.request_type === "UPGRADE"
                ? "upgrade"
                : issuing.request_type === "RETURN"
                  ? "return"
                  : isTransfer(issuing)
                    ? "transfer"
                    : "stock"
            }
            request={issuing}
            result={receiptResult}
            onResultChange={setReceiptResult}
            upgradeDevice={issuing.upgrade_device}
            value={receipt}
            onChange={(key, v) => setReceipt((f) => ({ ...f, [key]: v }))}
            devices={freeDevices}
            preferType={issuing.device_type}
            takenBy={takenBy}
            picked={receiptDevice}
            onPick={(d) => {
              setReceiptDevice(d);
              // เติมช่องใบเบิกจากข้อมูลอุปกรณ์ (CODE ไม่มีในข้อมูลอุปกรณ์ คงค่าเดิม แก้ต่อได้ทุกช่อง)
              setReceipt((f) => ({
                ...f,
                receipt_device_name: deviceLabel(d).slice(0, 150),
                receipt_brand: (d.brand ?? "").slice(0, 100),
                receipt_model: (d.model ?? "").slice(0, 100),
                receipt_serial: (d.serial_number ?? "").slice(0, 100),
                receipt_spec: deviceSpec(d).slice(0, 255),
              }));
            }}
            onUnpick={() => setReceiptDevice(null)}
            accessories={accessories}
            onToggleAccessory={(a) =>
              setAccessories((list) =>
                list.includes(a) ? list.filter((x) => x !== a) : [...list, a],
              )
            }
          />
          {extraDevices.length > 0 && (
            <ExtraDevicesFields
              devices={freeDevices}
              preferType={issuing.device_type}
              takenBy={takenBy}
              first={receiptDevice}
              value={extraDevices}
              onChange={setExtraDevices}
            />
          )}
        </ConfirmDialog>
      )}
    </>
  );
}

/** เปิดไฟล์ที่ผู้ขอเซ็นแล้วในแท็บใหม่ (ยังไม่มีไฟล์ = ปุ่มจางกดไม่ได้) */
function SignedFileIcon({ href, label }: { href: string | null; label: string }) {
  if (!href)
    return (
      <span
        role="link"
        aria-disabled="true"
        aria-label={label}
        title={`ผู้ขอยังไม่ได้อัปโหลด${label.replace("ที่เซ็นแล้ว", "ที่เซ็น")}`}
        className={btnIconDisabled}
      >
        <EyeIcon size={15} />
      </span>
    );
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={`เปิด${label}`}
      aria-label={`เปิด${label}`}
      className={btnIcon}
    >
      <EyeIcon size={15} />
    </a>
  );
}

/** รายละเอียดอุปกรณ์ที่ IT กรอกตอนออกใบเบิก (พิมพ์ลงส่วนรับมอบของใบเบิก) */
function ReceiptFields({
  kind,
  result,
  onResultChange,
  upgradeDevice,
  value,
  onChange,
  devices,
  preferType,
  takenBy,
  picked,
  onPick,
  onUnpick,
  accessories,
  onToggleAccessory,
  request,
}: {
  /** stock = เลือกอุปกรณ์จากคลัง (เบิก/ยืม) · upgrade = รายการอัพเกรด · return = เครื่องที่รับคืน · transfer = โอนย้าย */
  kind: "stock" | "upgrade" | "return" | "transfer";
  request: DeviceRequest;
  result: ReceiptResult | null;
  onResultChange: (v: ReceiptResult | null) => void;
  /** ใบอัพเกรด/คืน: เครื่องที่ผู้ขอเลือก (null = ใบรุ่นก่อนที่ไม่ได้เลือกเครื่อง) */
  upgradeDevice: UpgradeDevice | null;
  value: ReceiptForm;
  onChange: (key: keyof ReceiptInput, v: string) => void;
  devices: Device[];
  preferType: string;
  takenBy: Map<number, string>;
  picked: Device | null;
  onPick: (d: Device) => void;
  onUnpick: () => void;
  accessories: Accessory[];
  onToggleAccessory: (a: Accessory) => void;
}) {
  const upgrade = kind === "upgrade";
  if (kind === "transfer")
    return (
      <TransferIssueFields
        request={request}
        value={value}
        onChange={onChange}
        result={result}
        onResultChange={onResultChange}
        accessories={accessories}
        onToggleAccessory={onToggleAccessory}
      />
    );
  if (kind === "return")
    return (
      <ReturnFields
        device={upgradeDevice}
        value={value}
        onChange={onChange}
        result={result}
        onResultChange={onResultChange}
        accessories={accessories}
        onToggleAccessory={onToggleAccessory}
      />
    );
  return (
    <fieldset className="rounded-xl border border-border p-4 text-left">
      <legend className="px-1 text-xs font-semibold text-foreground">
        {upgrade ? "รายละเอียดการรับมอบ (อัพเกรด)" : "อุปกรณ์ที่เบิก"}
      </legend>
      {upgrade ? (
        // ใบอัพเกรด: ไม่เลือกอุปกรณ์จากคลัง IT กรอกรายละเอียดการรับมอบเอง (พิมพ์ลงส่วนรับมอบของใบ)
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-muted/40 px-3 py-2 text-xs sm:col-span-2">
            <span className="text-muted-foreground">อุปกรณ์ที่ขออัพเกรด: </span>
            <span className="font-medium text-foreground">
              {upgradeDevice
                ? [upgradeDevice.device_type, upgradeDeviceText(upgradeDevice)]
                    .filter(Boolean)
                    .join(" · ")
                : "ไม่ได้ระบุ"}
            </span>
            {isManualUpgradeDevice(upgradeDevice) && (
              <span className="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-2xs font-medium text-amber-700 dark:text-amber-300">
                ผู้ขอกรอกเอง · ไม่มีในรายชื่ออุปกรณ์
              </span>
            )}
          </div>
          <Field label="CODE">
            <TextInput
              size="sm"
              maxLength={100}
              value={value.receipt_code}
              onChange={(e) => onChange("receipt_code", e.target.value)}
            />
          </Field>
          <Field label="S/N / S/T">
            <TextInput
              size="sm"
              maxLength={100}
              value={value.receipt_serial}
              onChange={(e) => onChange("receipt_serial", e.target.value)}
            />
          </Field>
          <Field
            label={
              <>
                รายละเอียดการรับมอบอุปกรณ์
                <span className="ml-1 font-normal text-muted-foreground">
                  ({value.receipt_upgrade_items.trim().length}/
                  {UPGRADE_ITEMS_MAX})
                </span>
              </>
            }
            required
            className="sm:col-span-2"
          >
            <textarea
              rows={4}
              required
              maxLength={UPGRADE_ITEMS_MAX}
              value={value.receipt_upgrade_items}
              onChange={(e) =>
                onChange("receipt_upgrade_items", e.target.value)
              }
              placeholder="เช่น เพิ่ม RAM 16 GB เป็น 32 GB, เปลี่ยน SSD 512 GB"
              className={`${inputClass("sm")} h-auto py-2 leading-relaxed`}
            />
          </Field>
          <AccessoryChecks
            accessories={accessories}
            onToggle={onToggleAccessory}
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {DEVICE_FIELDS.map((f) => (
            <Fragment key={f.key}>
              <Field
                label={f.label}
                required={f.key === "receipt_device_name"}
                className={f.wide ? "sm:col-span-2" : ""}
              >
                {f.key === "receipt_device_name" ? (
                  <DevicePicker
                    devices={devices}
                    preferType={preferType}
                    takenBy={takenBy}
                    value={value.receipt_device_name}
                    maxLength={f.max}
                    placeholder={f.placeholder}
                    onType={(v) => onChange("receipt_device_name", v)}
                    onPick={onPick}
                  />
                ) : (
                  <TextInput
                    size="sm"
                    maxLength={f.max}
                    placeholder={f.placeholder}
                    value={value[f.key]}
                    onChange={(e) => onChange(f.key, e.target.value)}
                  />
                )}
              </Field>
              {f.key === "receipt_device_name" && (
                <p className="-mt-1.5 text-2xs text-muted-foreground sm:col-span-2">
                  {picked ? (
                    <>
                      เลือกจากคลัง:{" "}
                      <span className="font-medium text-foreground">
                        {deviceLabel(picked)}
                      </span>
                      {picked.serial_number && ` (S/N ${picked.serial_number})`}{" "}
                      · ไม่ได้จับคู่ให้ จับคู่เองที่หน้าจับคู่อุปกรณ์ ·{" "}
                      <button
                        type="button"
                        onClick={onUnpick}
                        className="font-medium text-primary hover:underline"
                      >
                        ยกเลิกการเลือก
                      </button>
                    </>
                  ) : (
                    `กดที่ช่องเพื่อเลือกจากอุปกรณ์ที่ว่าง (${devices.length} รายการ) หรือพิมพ์ชื่อเอง`
                  )}
                </p>
              )}
            </Fragment>
          ))}
          <AccessoryChecks
            accessories={accessories}
            onToggle={onToggleAccessory}
          />
        </div>
      )}
    </fieldset>
  );
}

/** ใบคืน: เครื่องที่ผู้ขอนำมาคืน + ผลการรับมอบ/อุปกรณ์เสริมที่ได้รับคืน (พิมพ์ลงส่วนรับมอบของใบ) */
function ReturnFields({
  device,
  value,
  onChange,
  result,
  onResultChange,
  accessories,
  onToggleAccessory,
}: {
  device: UpgradeDevice | null;
  value: ReceiptForm;
  onChange: (key: keyof ReceiptInput, v: string) => void;
  result: ReceiptResult | null;
  onResultChange: (v: ReceiptResult | null) => void;
  accessories: Accessory[];
  onToggleAccessory: (a: Accessory) => void;
}) {
  return (
    <fieldset className="rounded-xl border border-border p-4 text-left">
      <legend className="px-1 text-xs font-semibold text-foreground">
        รายละเอียดการรับคืน
      </legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-muted/40 px-3 py-2 text-xs sm:col-span-2">
          <span className="text-muted-foreground">อุปกรณ์ที่ขอคืน: </span>
          <span className="font-medium text-foreground">
            {device
              ? [device.device_type, upgradeDeviceText(device)]
                  .filter(Boolean)
                  .join(" · ")
              : "ไม่พบอุปกรณ์ (อาจถูกลบไปแล้ว)"}
          </span>
        </div>
        <Field label="ชื่ออุปกรณ์" required className="sm:col-span-2">
          <TextInput
            size="sm"
            required
            maxLength={150}
            value={value.receipt_device_name}
            onChange={(e) => onChange("receipt_device_name", e.target.value)}
          />
        </Field>
        <Field label="CODE">
          <TextInput
            size="sm"
            maxLength={100}
            value={value.receipt_code}
            onChange={(e) => onChange("receipt_code", e.target.value)}
          />
        </Field>
        <Field label="S/N / S/T">
          <TextInput
            size="sm"
            maxLength={100}
            value={value.receipt_serial}
            onChange={(e) => onChange("receipt_serial", e.target.value)}
          />
        </Field>
        <ResultChoices result={result} onResultChange={onResultChange} />
        <Field
          label={
            <>
              รายละเอียด / สภาพเครื่อง
              <span className="ml-1 font-normal text-muted-foreground">
                ({value.receipt_upgrade_items.trim().length}/{UPGRADE_ITEMS_MAX}
                )
              </span>
            </>
          }
          className="sm:col-span-2"
        >
          <textarea
            rows={3}
            maxLength={UPGRADE_ITEMS_MAX}
            value={value.receipt_upgrade_items}
            onChange={(e) => onChange("receipt_upgrade_items", e.target.value)}
            placeholder="เช่น ตัวเครื่องมีรอยขีดข่วนเล็กน้อย, Adapter ไม่ได้นำมาคืน"
            className={`${inputClass("sm")} h-auto py-2 leading-relaxed`}
          />
        </Field>
        <AccessoryChecks
          label="อุปกรณ์เสริมที่ได้รับคืน"
          accessories={accessories}
          onToggle={onToggleAccessory}
        />
      </div>
    </fieldset>
  );
}

/** ช่อง "ผลการรับมอบ" (ใบคืน/ใบโอนย้าย) null = เว้นให้ติ๊กเองในใบ */
function ResultChoices({
  result,
  onResultChange,
}: {
  result: ReceiptResult | null;
  onResultChange: (v: ReceiptResult | null) => void;
}) {
  const choices: { value: ReceiptResult | null; label: string }[] = [
    ...RECEIPT_RESULTS,
    { value: null, label: "ไม่ระบุ" },
  ];
  return (
    <fieldset className="sm:col-span-2">
      <legend className="mb-1.5 text-xs font-semibold text-foreground">ผลการรับมอบ</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((c) => {
          const checked = result === c.value;
          return (
            <label
              key={c.label}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                checked
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-foreground hover:bg-muted"
              }`}
            >
              <input
                type="radio"
                name="receipt_result"
                checked={checked}
                onChange={() => onResultChange(c.value)}
                className="accent-primary"
              />
              {c.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** ใบโอนย้าย: เครื่องที่โอน + ผู้รับ (เลือกไว้ตอนส่งใบ) IT กรอกผลการตรวจ/หมายเหตุ/อุปกรณ์เสริมที่ส่งต่อ */
function TransferIssueFields({
  request,
  value,
  onChange,
  result,
  onResultChange,
  accessories,
  onToggleAccessory,
}: {
  request: DeviceRequest;
  value: ReceiptForm;
  onChange: (key: keyof ReceiptInput, v: string) => void;
  result: ReceiptResult | null;
  onResultChange: (v: ReceiptResult | null) => void;
  accessories: Accessory[];
  onToggleAccessory: (a: Accessory) => void;
}) {
  const items = [...(request.transfer_items ?? [])].sort((a, b) => a.item_no - b.item_no);
  return (
    <fieldset className="rounded-xl border border-border p-4 text-left">
      <legend className="px-1 text-xs font-semibold text-foreground">รายละเอียดการโอนย้าย</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-muted/40 px-3 py-2 text-xs sm:col-span-2">
          <p>
            <span className="text-muted-foreground">ผู้โอน: </span>
            <span className="font-medium text-foreground">
              {request.requester_name} ({request.employee_code})
            </span>
            <span className="mx-1.5 text-muted-foreground">→</span>
            <span className="text-muted-foreground">ผู้รับ: </span>
            <span className="font-medium text-foreground">
              {transferToText(request)}
              {request.transfer_to_department && ` · ${request.transfer_to_department}`}
            </span>
          </p>
          <ul className="mt-1.5 space-y-0.5">
            {items.map((i) => (
              <li key={i.item_no} className="text-foreground">
                {i.item_no}. {[i.code, i.device_name, i.serial && `S/N ${i.serial}`].filter(Boolean).join(" · ")}
              </li>
            ))}
          </ul>
        </div>
        <ResultChoices result={result} onResultChange={onResultChange} />
        <Field
          label={
            <>
              หมายเหตุ / สภาพเครื่อง
              <span className="ml-1 font-normal text-muted-foreground">
                ({value.receipt_upgrade_items.trim().length}/{UPGRADE_ITEMS_MAX})
              </span>
            </>
          }
          className="sm:col-span-2"
        >
          <textarea
            rows={3}
            maxLength={UPGRADE_ITEMS_MAX}
            value={value.receipt_upgrade_items}
            onChange={(e) => onChange("receipt_upgrade_items", e.target.value)}
            placeholder="เช่น ตัวเครื่องมีรอยขีดข่วนเล็กน้อย, ล้างข้อมูลผู้ใช้เดิมแล้ว"
            className={`${inputClass("sm")} h-auto py-2 leading-relaxed`}
          />
        </Field>
        <AccessoryChecks
          label="อุปกรณ์เสริมที่ส่งต่อพร้อมเครื่อง"
          accessories={accessories}
          onToggle={onToggleAccessory}
        />
      </div>
    </fieldset>
  );
}

/** ติ๊กอุปกรณ์เสริมที่ส่งมอบ (พิมพ์ลงส่วนรับมอบของใบ) */
function AccessoryChecks({
  label = "อุปกรณ์เสริม",
  accessories,
  onToggle,
}: {
  label?: string;
  accessories: Accessory[];
  onToggle: (a: Accessory) => void;
}) {
  return (
    <fieldset className="sm:col-span-2">
      <legend className="mb-1.5 text-xs font-semibold text-foreground">
        {label}
      </legend>
      <div className="flex flex-wrap gap-2">
        {ACCESSORIES.map(({ value: a, label }) => {
          const checked = accessories.includes(a);
          return (
            <label
              key={a}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                checked
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-foreground hover:bg-muted"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(a)}
                className="h-3.5 w-3.5 accent-primary"
              />
              {label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** อนุมัติใบอัพเกรด: แก้สเปคเครื่อง (ไม่บังคับ แก้เฉพาะช่องที่เปลี่ยน) */
function SpecUpdateFields({
  rows,
  device,
  value,
  settings,
  onChange,
}: {
  rows: typeof SPEC_ROWS;
  device: UpgradeDevice;
  value: SpecForm;
  settings: SettingOption[];
  onChange: (key: SpecField, value: string) => void;
}) {
  return (
    <fieldset className="mt-4 rounded-xl border border-border p-4 text-left">
      <legend className="px-1 text-xs font-semibold text-foreground">
        อัปเดตสเปคเครื่อง (ไม่บังคับ)
      </legend>
      <p className="mb-3 text-2xs text-muted-foreground">
        {device.device_type} · {upgradeDeviceText(device)} — แก้เฉพาะช่องที่เปลี่ยน
        ระบบจะอัปเดตข้อมูลอุปกรณ์และเก็บค่าก่อน/หลังไว้ในประวัติการอัพเกรด
      </p>
      <div className="space-y-2.5">
        {rows.map(({ key, label, category }) => {
          const old = device[key] ?? "";
          const changed = value[key].trim() !== old;
          return (
            <div
              key={key}
              className="grid grid-cols-[5rem_1fr] items-center gap-3"
            >
              <span className="text-xs font-medium text-foreground">
                {label}
              </span>
              <div>
                <TextInput
                  size="sm"
                  maxLength={100}
                  list={`spec-options-${key}`}
                  value={value[key]}
                  placeholder="-"
                  onChange={(e) => onChange(key, e.target.value)}
                  className={
                    changed
                      ? "border-amber-500 focus:border-amber-500"
                      : undefined
                  }
                />
                <datalist id={`spec-options-${key}`}>
                  {specOptionValues(settings, category, device.device_type).map((o) => (
                    <option key={o} value={o} />
                  ))}
                </datalist>
                {changed && (
                  <p className="mt-1 text-2xs text-amber-700 dark:text-amber-300">
                    {old || "(ว่าง)"} → {value[key].trim() || "(ว่าง)"}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
