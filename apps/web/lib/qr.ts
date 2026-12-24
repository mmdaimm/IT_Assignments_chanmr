import qrcode from "qrcode-generator";
import type { Device } from "@/lib/api";

// ค่าเริ่มต้นของ library ตัดตัวอักษรเหลือ 1 byte (ภาษาไทยเพี้ยน) ต้องเข้ารหัสเป็น UTF-8
// (ตัว ESM ไม่มี stringToBytesFuncs จึงเขียนเองด้วย TextEncoder)
qrcode.stringToBytes = (s: string) => Array.from(new TextEncoder().encode(s));

/** ที่อยู่หน้าสแกนของอุปกรณ์ (ใส่ใน QR) */
export const scanUrl = (origin: string, assetCode: string) =>
  `${origin}/d/${encodeURIComponent(assetCode)}`;

/**
 * QR เป็น path ของ SVG (1 หน่วย = 1 ช่อง ไม่มีขอบ) และขนาดด้าน
 * แก้ความผิดพลาดระดับ M (เสียหาย/สกปรกได้ ~15%) พอสำหรับสติกเกอร์ที่ติดบนเครื่อง
 */
export function qrPath(text: string) {
  const qr = qrcode(0, "M");
  qr.addData(text, "Byte");
  qr.make();
  const size = qr.getModuleCount();
  let d = "";
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (qr.isDark(row, col)) d += `M${col} ${row}h1v1h-1z`;
    }
  }
  return { d, size };
}

/**
 * ข้อความยาวสุดที่ใส่ใน QR ของสติกเกอร์ได้ (QR version 12 ระดับ M = 65 × 65 ช่อง)
 * บน QR กว้าง 28 มม. ช่องละ ~0.41 มม. มือถือยังสแกนได้ ถ้ายาวกว่านี้ช่องจะเล็กจนสแกนยาก
 */
export const QR_TEXT_MAX_BYTES = 287;

const bytes = (s: string) => new TextEncoder().encode(s).length;

/** "2024-01-15" → "15/01/2567" */
const thaiDate = (iso: string | null) => {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${Number(m[1]) + 543}` : null;
};

const join = (parts: (string | null | false | undefined)[]) =>
  parts.filter((p): p is string => !!p && p.trim() !== "").join(" · ");

/**
 * ข้อความรายละเอียดเครื่องที่ใส่ใน QR (สแกนแล้วอ่านได้ทันที ไม่ต้องใช้เว็บ)
 * ใครสแกนก็อ่านได้ จึงไม่ใส่ชื่อคนถือเครื่อง TeamViewer ID หมายเหตุ และสถานะ (เปลี่ยนบ่อย)
 * ถ้ายาวเกินจะตัดบรรทัดที่สำคัญน้อยออกก่อน (omitted = ชื่อบรรทัดที่ถูกตัด)
 */
/** showSpecs = false: ประเภทนี้ไม่มีช่องสเปค ไม่ใส่ CPU/RAM/HDD/VGA ที่อาจค้างจากประเภทเดิม (ข้อมูลยังเก็บไว้) */
export function deviceQrText(d: Device, showSpecs = true) {
  const name = d.device_name || d.device_type;
  const lower = name.toLowerCase();
  // ประเภท/ยี่ห้อ/รุ่น ที่ยังไม่อยู่ในชื่อเครื่อง (ชื่อมักเป็น "Notebook Dell Latitude 5440" อยู่แล้ว)
  const extra = [d.device_type, d.brand, d.model].filter(
    (p): p is string => !!p && !lower.includes(p.toLowerCase()),
  );
  const purchase = thaiDate(d.purchase_date);
  const warranty = thaiDate(d.warranty_expiry);
  // [ชื่อบรรทัด, ข้อความ, ลำดับการตัดทิ้ง (มาก = ตัดก่อน, 0 = ไม่ตัด)]
  const lines: [string, string, number][] = [
    // แอปกล้องมือถือโชว์แค่ 1–2 บรรทัดแรก จึงเรียงรหัส ชื่อ S/N ไว้บนสุด
    ["รหัส", join([d.asset_code, name]), 0],
    ["Serial", d.serial_number ? `S/N ${d.serial_number}` : "", 1],
    ["ประเภท/รุ่น", join(extra), 4],
    ["CPU", showSpecs && d.cpu ? `CPU ${d.cpu}` : "", 2],
    ["RAM/HDD", showSpecs ? join([d.ram && `RAM ${d.ram}`, d.hdd && `HDD ${d.hdd}`]) : "", 3],
    ["VGA/จอ", join([showSpecs && d.vga && `VGA ${d.vga}`, d.monitor && `จอ ${d.monitor}`]), 6],
    ["สี", d.color ? `สี ${d.color}` : "", 8],
    ["วันที่ซื้อ/ประกัน", join([purchase && `ซื้อ ${purchase}`, warranty && `ประกันถึง ${warranty}`]), 5],
    ["หัว", "ทรัพย์สิน Chan M&R", 0],
  ];
  let kept = lines.filter(([, text]) => text);
  const omitted: string[] = [];
  const total = () => bytes(kept.map(([, t]) => t).join("\n"));
  while (total() > QR_TEXT_MAX_BYTES) {
    const drop = kept.reduce((a, b) => (b[2] > a[2] ? b : a));
    if (drop[2] === 0) break;
    omitted.push(drop[0]);
    kept = kept.filter((l) => l !== drop);
  }
  // เหลือแค่หัวกับรหัสแล้วยังยาวเกิน (ชื่อเครื่องยาวมาก): ตัดท้ายชื่อ
  let text = kept.map(([, t]) => t).join("\n");
  while (bytes(text) > QR_TEXT_MAX_BYTES) text = text.slice(0, -1);
  if (text.length < kept.map(([, t]) => t).join("\n").length) omitted.push("ท้ายชื่อเครื่อง");
  return { text, omitted };
}

/** ที่อยู่ที่ใช้ทดสอบในเครื่อง: QR ที่พิมพ์จากที่อยู่นี้ใช้ได้แค่ในเครื่อง/วงแลนนี้ */
export const isLocalOrigin = (origin: string) => {
  const host = new URL(origin).hostname;
  return (
    host === "localhost" ||
    host.endsWith(".local") ||
    /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
    host === "[::1]"
  );
};
