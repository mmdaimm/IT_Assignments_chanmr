/* ========================================================================== */
/* แปลงแถวจาก Excel เป็นข้อมูลพนักงาน/อุปกรณ์ พร้อมตรวจทีละแถวก่อนนำเข้า               */
/* หัวคอลัมน์ตรงกับไฟล์ที่ส่งออกจากระบบ (lib/export-columns.ts) ใช้ไฟล์นั้นเป็นต้นแบบได้    */
/* เพิ่มอย่างเดียว: รหัสพนักงาน/Serial ที่มีอยู่แล้วจะข้าม ไม่ทับข้อมูลเดิม                 */
/* ========================================================================== */
import {
  getDeviceDisplayName,
  type Device,
  type DeviceInput,
  type Employee,
  type EmployeeInput,
  type SettingOption,
} from "@/lib/api";
import {
  DEVICE_STATUS_LABEL,
  EMPLOYEE_STATUS_LABEL,
  closedOptionValues,
  hasMonitor,
  isSoftware,
  optionValues,
} from "@/lib/constants";
import {
  EMAIL_FORMAT_MSG,
  PHONE_FORMAT_MSG,
  isValidEmail,
  isValidPhone,
  normalizeEmail,
  normalizePhone,
} from "@/lib/contact";
import { excelDate, type SheetRow } from "@/lib/xlsx-read";

/** ต้องไม่เกินค่าที่ API รับ (IMPORT_MAX ใน apps/api/src/lib/import.ts) */
const IMPORT_MAX = 2000;

export type ImportRow<T> = {
  /** เลขแถวใน Excel */
  number: number;
  label: string;
  detail: string;
  errors: string[];
  notes: string[];
  /** มีในระบบแล้ว: ข้าม */
  exists: boolean;
  data: T;
};

export type ImportResult<T> = {
  rows: ImportRow<T>[];
  /** หัวคอลัมน์ในไฟล์ที่ไม่ได้ใช้ */
  ignored: string[];
  /** เรื่องที่ควรดูก่อนกดนำเข้า */
  warnings: string[];
};

type Column = {
  key: string;
  header: string;
  required?: boolean;
  /** ชื่อหัวคอลัมน์อื่นที่รับได้ */
  aliases?: string[];
  max?: number;
};

// max = ความยาวที่ API รับ (bodyProps ใน routes/employees.ts และ routes/devices.ts)
export const EMPLOYEE_IMPORT_COLUMNS: Column[] = [
  { key: "employee_code", header: "รหัสพนักงาน", required: true, aliases: ["รหัส"], max: 20 },
  { key: "first_name", header: "ชื่อ", required: true, max: 100 },
  { key: "last_name", header: "นามสกุล", required: true, max: 100 },
  { key: "department", header: "แผนก" },
  { key: "location", header: "สถานที่", aliases: ["ไซต์", "สาขา", "ไซต์/สาขา"] },
  { key: "email", header: "อีเมล", aliases: ["email", "e-mail"], max: 255 },
  {
    key: "phone",
    header: "เบอร์โทร",
    aliases: ["เบอร์โทรศัพท์", "เบอร์ติดต่อ", "โทรศัพท์"],
    max: 20,
  },
  { key: "status", header: "สถานะ" },
];

export const DEVICE_IMPORT_COLUMNS: Column[] = [
  { key: "device_type", header: "ประเภท", required: true, aliases: ["ประเภทอุปกรณ์"] },
  { key: "asset_code", header: "รหัสทรัพย์สิน", aliases: ["asset code", "รหัสครุภัณฑ์"], max: 30 },
  { key: "device_name", header: "ชื่ออุปกรณ์", aliases: ["ชื่อโปรแกรม"] },
  { key: "brand", header: "ยี่ห้อ", max: 100 },
  { key: "model", header: "รุ่น", max: 100 },
  { key: "serial_number", header: "Serial", aliases: ["serial number", "s/n", "sn"], max: 100 },
  { key: "teamview_id", header: "TeamViewer ID", aliases: ["teamviewer"], max: 50 },
  { key: "color", header: "สี", max: 50 },
  { key: "cpu", header: "CPU", max: 100 },
  { key: "vga", header: "VGA", max: 100 },
  { key: "ram", header: "RAM", max: 100 },
  { key: "hdd", header: "HDD", aliases: ["harddisk", "ssd"], max: 100 },
  { key: "monitor", header: "จอ", aliases: ["monitor"], max: 100 },
  { key: "purchase_date", header: "วันที่ซื้อ" },
  { key: "warranty_expiry", header: "หมดประกัน", aliases: ["วันหมดประกัน"] },
  { key: "status", header: "สถานะ" },
  { key: "notes", header: "หมายเหตุ", max: 5000 },
];

// คอลัมน์ในไฟล์ที่ส่งออกจากระบบซึ่งนำเข้าไม่ได้อยู่แล้ว ไม่ต้องแจ้ง
const EXPORT_ONLY = ["id", "อุปกรณ์ที่ถืออยู่"];

const SPACES = /[\s\u200b-\u200d\u2060\ufeff]+/g;

/** เทียบข้อความแบบไม่สนตัวพิมพ์และช่องว่างซ้ำ */
const fold = (s: string) =>
  s.normalize("NFC").replace(SPACES, " ").trim().toLowerCase();

/** หาแถวหัวตาราง (ใน 10 แถวแรกที่มีข้อมูล) แล้วจับคู่ชื่อหัวกับช่องข้อมูล */
function findHeader(sheet: SheetRow[], columns: Column[]) {
  const required = columns.filter((c) => c.required);
  for (const [i, row] of sheet.slice(0, 10).entries()) {
    const at = new Map<string, number>();
    const repeated: string[] = [];
    const ignored: string[] = [];
    row.cells.forEach((cell, col) => {
      const name = fold(cell?.text ?? "").replace(/\s*\*$/, "");
      if (!name) return;
      const column = columns.find((c) =>
        [c.header, ...(c.aliases ?? [])].some((h) => fold(h) === name),
      );
      if (!column) {
        if (!EXPORT_ONLY.includes(name)) ignored.push(cell!.text.trim());
      } else if (at.has(column.key)) repeated.push(column.header);
      else at.set(column.key, col);
    });
    if (!required.every((c) => at.has(c.key))) continue;
    if (repeated.length > 0) {
      throw new Error(`หัวคอลัมน์ "${repeated[0]}" มีซ้ำกันในไฟล์`);
    }
    return { at, ignored, body: sheet.slice(i + 1) };
  }
  throw new Error(
    `ไม่พบหัวคอลัมน์ที่ต้องมี: ${required.map((c) => c.header).join(", ")} กรุณาใช้ไฟล์ต้นแบบ`,
  );
}

/**
 * รับ 2026-01-31, 31/01/2026, 31-1-2569 (พ.ศ.) และเลขวันที่ของ Excel
 * คืน YYYY-MM-DD หรือ null ถ้าไม่ใช่วันที่ที่มีอยู่จริง
 */
function parseDate(value: string, numeric: boolean): string | null {
  const s = (numeric && excelDate(Number(value))) || value;
  const ymd = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s);
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (!ymd && !dmy) return null;
  const [y, m, d] = (ymd ? [ymd[1], ymd[2], ymd[3]] : [dmy![3], dmy![2], dmy![1]]).map(Number);
  const year = y >= 2400 ? y - 543 : y;
  if (year < 1980 || year > 2100) return null;
  const date = new Date(Date.UTC(year, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

/** อ่านทีละช่องของแถวเดียว เก็บข้อผิดพลาดทุกช่องไว้แสดงพร้อมกัน */
class RowReader {
  errors: string[] = [];
  notes: string[] = [];

  constructor(
    private row: SheetRow,
    private at: Map<string, number>,
    private columns: Column[],
  ) {}

  private cell = (key: string) => this.row.cells[this.at.get(key) ?? -1];
  private column = (key: string) => this.columns.find((c) => c.key === key)!;

  /** ช่องนี้ Excel เก็บเป็นตัวเลข */
  isNumeric = (key: string) => this.cell(key)?.numeric === true;

  text(key: string): string | null {
    const { header, required, max } = this.column(key);
    const cell = this.cell(key);
    if (cell?.error) {
      this.errors.push(`${header}: สูตรใน Excel ผิดพลาด (${cell.text})`);
      return null;
    }
    // ช่องที่มีหลายบรรทัด (หมายเหตุ) คงบรรทัดไว้ ตัดเฉพาะหัวท้าย
    const value = cell?.text.replace(/^[\s\u200b-\u200d\u2060\ufeff]+|[\s\u200b-\u200d\u2060\ufeff]+$/g, "");
    if (!value) {
      if (required) this.errors.push(`ไม่ได้กรอก${header}`);
      return null;
    }
    // Excel เก็บเลขได้แม่นยำ 15 หลัก เกินกว่านั้นตัวท้ายกลายเป็น 0 ไปแล้ว
    if (cell?.numeric && Math.abs(Number(value)) >= 1e15) {
      this.errors.push(
        `${header}: เลขยาวเกิน 15 หลัก Excel ปัดเลขท้ายไปแล้ว ให้ตั้งช่องเป็น Text แล้วกรอกใหม่`,
      );
    }
    if (max && value.length > max) this.errors.push(`${header}: ยาวเกิน ${max} ตัวอักษร`);
    return value;
  }

  /** ค่าที่ต้องมีในหน้าตั้งค่า คืนค่าที่สะกดตามหน้าตั้งค่า · closed = ตัวเลือกที่ปิดใช้งานแล้ว */
  option(key: string, values: string[], closed: string[] = []): string | null {
    const value = this.text(key);
    if (!value) return null;
    const known = values.find((v) => fold(v) === fold(value));
    if (!known) {
      const { header } = this.column(key);
      this.errors.push(
        closed.some((v) => fold(v) === fold(value))
          ? `${header} "${value}" ปิดใช้งานแล้วในหน้าตั้งค่า`
          : `${header} "${value}" ไม่มีในหน้าตั้งค่า`,
      );
    }
    return known ?? value;
  }

  date(key: string): string | null {
    const value = this.text(key);
    if (!value) return null;
    const date = parseDate(value, this.isNumeric(key));
    if (!date) {
      this.errors.push(
        `${this.column(key).header} "${value}" ไม่ถูกต้อง (ใช้ วัน/เดือน/ปี เช่น 31/01/2026)`,
      );
    }
    return date;
  }

  /** ช่องสถานะ: รับชื่อไทยตามที่แสดงในระบบ ว่าง = ค่าแรกของรายการ */
  status<K extends string>(labels: Record<K, string>, aliases: Record<string, K>): K {
    const keys = Object.keys(labels) as K[];
    const value = this.text("status");
    if (!value) return keys[0];
    const known =
      keys.find((k) => [k, labels[k]].some((v) => fold(v) === fold(value))) ??
      aliases[fold(value)];
    if (!known) {
      this.errors.push(`สถานะ "${value}" ไม่ถูกต้อง (ใช้: ${Object.values(labels).join(", ")})`);
    }
    return known ?? keys[0];
  }
}

function parseRows<T>(
  sheet: SheetRow[],
  columns: Column[],
  /** ช่องที่ห้ามซ้ำ */
  unique: { header: string; value: (data: T) => string | null | undefined; existing: string[] },
  toRow: (read: RowReader) => Pick<ImportRow<T>, "label" | "detail" | "data">,
) {
  const { at, ignored, body } = findHeader(sheet, columns);
  const existing = new Set(unique.existing.map(fold));
  const firstSeen = new Map<string, number>();

  const rows = body
    // แถวที่มีข้อมูลเฉพาะคอลัมน์ที่ไม่ได้ใช้ (เช่น เลขลำดับที่ลากไว้เกิน) ถือว่าว่าง
    .filter((row) => [...at.values()].some((col) => row.cells[col]?.text.trim()))
    .map((row): ImportRow<T> => {
      const read = new RowReader(row, at, columns);
      const parsed = toRow(read);
      const value = unique.value(parsed.data);
      const key = value ? fold(value) : null;
      if (key) {
        const seen = firstSeen.get(key);
        if (seen === undefined) firstSeen.set(key, row.number);
        else read.errors.push(`${unique.header} "${value}" ซ้ำกับแถว ${seen}`);
      }
      return {
        ...parsed,
        number: row.number,
        errors: read.errors,
        notes: read.notes,
        exists: key !== null && existing.has(key),
      };
    });

  if (rows.length === 0) throw new Error("ไม่พบข้อมูลใต้หัวตาราง");
  if (rows.length > IMPORT_MAX) {
    throw new Error(
      `นำเข้าได้ครั้งละไม่เกิน ${IMPORT_MAX.toLocaleString()} แถว (ไฟล์นี้มี ${rows.length.toLocaleString()} แถว)`,
    );
  }
  return { rows, ignored };
}

export function parseEmployees(
  sheet: SheetRow[],
  settings: SettingOption[],
  current: Employee[],
): ImportResult<EmployeeInput> {
  const departments = optionValues(settings, "DEPARTMENT");
  const locations = optionValues(settings, "LOCATION");
  const closedLocations = closedOptionValues(settings, "LOCATION");
  const { rows, ignored } = parseRows<EmployeeInput>(
    sheet,
    EMPLOYEE_IMPORT_COLUMNS,
    {
      header: "รหัสพนักงาน",
      value: (e) => e.employee_code,
      existing: current.map((e) => e.employee_code),
    },
    (read) => {
      const code = read.text("employee_code") ?? "";
      if (read.isNumeric("employee_code")) {
        read.notes.push("รหัสเป็นช่องตัวเลข ถ้ารหัสจริงขึ้นต้นด้วย 0 ให้ตั้งช่องเป็น Text แล้วกรอกใหม่");
      }
      let phone = read.text("phone");
      // เบอร์ไทยที่พิมพ์ในช่องตัวเลข Excel ตัด 0 ตัวหน้าทิ้ง (ต้องถูก เพราะใช้ยืนยันตัวตอนผูก LINE)
      if (phone && read.isNumeric("phone") && /^[1-9]\d{7,8}$/.test(phone)) {
        phone = `0${phone}`;
        read.notes.push(`เติมเลข 0 หน้าเบอร์โทรให้: ${phone}`);
      }
      if (phone && !isValidPhone(phone)) read.errors.push(`${PHONE_FORMAT_MSG}: "${phone}"`);
      const email = read.text("email");
      if (email && !isValidEmail(email)) read.errors.push(`${EMAIL_FORMAT_MSG}: "${email}"`);
      const data = {
        employee_code: code,
        first_name: read.text("first_name") ?? "",
        last_name: read.text("last_name") ?? "",
        department: read.option("department", departments),
        location: read.option("location", locations, closedLocations),
        email,
        phone,
        status: read.status(EMPLOYEE_STATUS_LABEL, { ปฏิบัติงาน: "ACTIVE", ลาออก: "INACTIVE" }),
      };
      return {
        label: `${code} ${data.first_name} ${data.last_name}`.trim(),
        detail: [data.department, data.location, phone].filter(Boolean).join(" · "),
        data,
      };
    },
  );

  checkContactDuplicates(rows, current);

  const warnings: string[] = [];
  const fresh = rows.filter((r) => !r.exists && r.data.status === "ACTIVE");
  // แผนก IT = ผู้ดูแลระบบ พิมพ์แผนกผิดเท่ากับให้สิทธิ์ผิดคน
  const managers = fresh.filter((r) => r.data.department?.toUpperCase() === "IT");
  if (managers.length > 0) {
    warnings.push(
      `${managers.length} คนอยู่แผนก IT จะแก้ไขข้อมูลได้ทั้งระบบ: ${managers.map((r) => r.label).join(", ")}`,
    );
  }
  const noPhone = fresh.filter((r) => !r.data.phone).length;
  if (noPhone > 0) {
    warnings.push(`${noPhone} คนไม่มีเบอร์โทร จะเข้าใช้งานด้วย LINE ไม่ได้จนกว่าจะเพิ่มเบอร์`);
  }
  return { rows, ignored, warnings };
}

/**
 * เบอร์โทร/อีเมลห้ามซ้ำกับพนักงานคนอื่น (API ปฏิเสธทั้งไฟล์ถ้าซ้ำ จึงแสดงให้เห็นก่อนกดนำเข้า)
 * เทียบกับพนักงานในระบบ และกับแถวก่อนหน้าในไฟล์ · แถวที่รหัสมีในระบบแล้วจะถูกข้าม ไม่ต้องตรวจ
 */
function checkContactDuplicates(rows: ImportRow<EmployeeInput>[], current: Employee[]) {
  const fields = [
    { label: "เบอร์โทร", key: "phone", norm: normalizePhone },
    { label: "อีเมล", key: "email", norm: normalizeEmail },
  ] as const;
  for (const { label, key, norm } of fields) {
    const owners = new Map<string, string>();
    for (const e of current) {
      const value = e[key] && norm(e[key]);
      if (value) owners.set(value, e.employee_code);
    }
    const firstSeen = new Map<string, number>();
    for (const row of rows) {
      const raw = row.data[key];
      const value = !row.exists && raw ? norm(raw) : "";
      if (!value) continue;
      const owner = owners.get(value);
      const seen = firstSeen.get(value);
      if (owner) row.errors.push(`${label} "${raw}" ซ้ำกับพนักงานรหัส ${owner}`);
      else if (seen !== undefined) row.errors.push(`${label} "${raw}" ซ้ำกับแถว ${seen}`);
      else firstSeen.set(value, row.number);
    }
  }
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function parseDevices(
  sheet: SheetRow[],
  settings: SettingOption[],
  current: Device[],
): ImportResult<DeviceInput> {
  const types = optionValues(settings, "DEVICE_TYPE");
  const programs = optionValues(settings, "SOFTWARE");
  const assetCodes = new Set(current.flatMap((d) => (d.asset_code ? [fold(d.asset_code)] : [])));
  const { rows, ignored } = parseRows<DeviceInput>(
    sheet,
    DEVICE_IMPORT_COLUMNS,
    {
      header: "Serial",
      value: (d) => d.serial_number,
      existing: current.flatMap((d) => d.serial_number ?? []),
    },
    (read) => {
      // ช่องที่ใช้ได้ในแต่ละประเภทตรงกับฟอร์มเพิ่มอุปกรณ์ (features/devices/devices-view.tsx)
      const type = read.option("device_type", types) ?? "";
      const software = isSoftware(settings, type);
      const hardware = (key: string) => (software ? null : read.text(key));
      const spec = {
        device_type: type,
        brand: hardware("brand"),
        model: hardware("model"),
        serial_number: read.text("serial_number"),
        teamview_id: read.text("teamview_id"),
      };
      // ซอฟต์แวร์ใช้ชื่อโปรแกรม ประเภทอื่นระบบตั้งชื่อเองจากยี่ห้อ รุ่น Serial
      const name = software
        ? (read.option("device_name", programs) ?? "")
        : getDeviceDisplayName(spec).slice(0, 100);
      if (software && !name) read.errors.push("ซอฟต์แวร์ต้องกรอกชื่ออุปกรณ์ (ชื่อโปรแกรม)");

      const purchase = read.date("purchase_date");
      const warranty = read.date("warranty_expiry");
      if (purchase && warranty && warranty < purchase) {
        read.errors.push("วันหมดประกันอยู่ก่อนวันที่ซื้อ");
      }
      // ว่าง = ระบบออกรหัสให้ / กรอกเอง: อยู่ใน URL ของ QR (ตรงกับ ASSET_CODE_PATTERN ของ API)
      const assetCode = read.text("asset_code");
      if (assetCode && !/^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/.test(assetCode)) {
        read.errors.push(`รหัสทรัพย์สิน "${assetCode}" ใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข . _ - ไม่มีช่องว่าง`);
      }
      if (assetCode && assetCodes.has(fold(assetCode))) {
        read.notes.push(`รหัสทรัพย์สิน ${assetCode} มีในระบบแล้ว แถวนี้จะถูกข้าม`);
      }
      const notes = read.text("notes");
      return {
        label: name || type,
        detail: [type, spec.serial_number && `S/N ${spec.serial_number}`]
          .filter(Boolean)
          .join(" · "),
        data: {
          ...spec,
          asset_code: assetCode,
          device_name: name,
          teamview_id: read.text("teamview_id"),
          color: hardware("color"),
          cpu: read.text("cpu"),
          vga: read.text("vga"),
          ram: read.text("ram"),
          hdd: read.text("hdd"),
          monitor: hasMonitor(type) ? read.text("monitor") : null,
          purchase_date: purchase,
          warranty_expiry: warranty,
          status: read.status(DEVICE_STATUS_LABEL, { ว่าง: "AVAILABLE" }),
          // หมายเหตุในระบบเป็น HTML
          notes:
            notes &&
            notes
              .split(/\r?\n/)
              .map((line) => `<p>${escapeHtml(line)}</p>`)
              .join(""),
        },
      };
    },
  );

  const warnings: string[] = [];
  const noSerial = rows.filter((r) => !r.data.serial_number).length;
  if (noSerial > 0) {
    warnings.push(
      `${noSerial} แถวไม่มี Serial ระบบตรวจซ้ำให้ไม่ได้ ถ้านำเข้าไฟล์นี้อีกครั้งจะเพิ่มซ้ำ`,
    );
  }
  return { rows, ignored, warnings };
}
