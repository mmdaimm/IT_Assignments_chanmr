/* ========================================================================== */
/* สร้างไฟล์ Excel (.xlsx) ในเบราว์เซอร์ โดยไม่ใช้ไลบรารีภายนอก                       */
/* .xlsx = zip ของไฟล์ XML ไม่กี่ไฟล์ จึงเขียนเองได้ (zip แบบไม่บีบอัด STORE)          */
/* - ข้อความทุกช่องเป็น text: รหัสพนักงาน/เบอร์โทรที่ขึ้นต้นด้วย 0 ไม่ถูกตัด               */
/* - แถวหัวตารางตัวหนา ตรึงไว้ด้านบน และมีปุ่มกรอง (AutoFilter)                      */
/* ========================================================================== */

export type XlsxCell = string | number | null | undefined;

export type XlsxColumn<T> = {
  header: string;
  value: (row: T) => XlsxCell;
  /** ความกว้างคอลัมน์ (จำนวนตัวอักษร) ไม่ใส่ = คำนวณจากข้อมูล */
  width?: number;
};

const enc = new TextEncoder();

// ตัวอักษรควบคุมที่ XML ไม่อนุญาต (ยกเว้น tab/newline) ต้องตัดทิ้ง ไม่งั้น Excel เปิดไฟล์ไม่ได้
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

const escapeXml = (s: string) =>
  s
    .replace(INVALID_XML, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** เลขคอลัมน์ (0 = A) เป็นตัวอักษรแบบ Excel: A..Z, AA.. */
function colName(index: number) {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Excel ห้ามใช้ []:*?/\ ในชื่อ sheet และยาวได้ไม่เกิน 31 ตัว */
const sheetTitle = (name: string) =>
  name.replace(/[[\]:*?/\\]/g, " ").slice(0, 31) || "Sheet1";

function cellXml(ref: string, value: XlsxCell, style = 0) {
  const s = style ? ` s="${style}"` : "";
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${ref}"${s}><v>${value}</v></c>`;
  }
  // Excel เก็บได้ไม่เกิน 32767 ตัวอักษรต่อช่อง
  const text = escapeXml(String(value).slice(0, 32767));
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
}

function sheetXml<T>(columns: XlsxColumn<T>[], rows: T[], textColumns: boolean) {
  const values = rows.map((row) => columns.map((c) => c.value(row)));
  const widths = columns.map((c, i) => {
    if (c.width) return c.width;
    const longest = Math.max(
      c.header.length,
      ...values.map((r) =>
        Math.max(
          ...String(r[i] ?? "")
            .split("\n")
            .map((l) => l.length),
        ),
      ),
    );
    return Math.min(60, Math.max(8, longest + 2));
  });
  const lastCol = colName(Math.max(columns.length - 1, 0));
  const lastRow = rows.length + 1;

  const header = `<row r="1">${columns
    .map((c, i) => cellXml(`${colName(i)}1`, c.header, 1))
    .join("")}</row>`;
  const body = values
    .map(
      (r, ri) =>
        `<row r="${ri + 2}">${r.map((v, ci) => cellXml(`${colName(ci)}${ri + 2}`, v)).join("")}</row>`,
    )
    .join("");

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0">` +
    `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>` +
    `</sheetView></sheetViews>` +
    `<cols>${widths
      .map(
        (w, i) =>
          `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${textColumns ? ' style="2"' : ""}/>`,
      )
      .join("")}</cols>` +
    `<sheetData>${header}${body}</sheetData>` +
    `<autoFilter ref="A1:${lastCol}${lastRow}"/>` +
    `</worksheet>`
  );
}

const CONTENT_TYPES =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
  `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
  `<Default Extension="xml" ContentType="application/xml"/>` +
  `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
  `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
  `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
  `</Types>`;

const ROOT_RELS =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
  `</Relationships>`;

const WORKBOOK_RELS =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
  `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
  `</Relationships>`;

// style 0 = ปกติ, 1 = หัวตาราง (ตัวหนา พื้นเทา), 2 = ข้อความ (Text)
const STYLES =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
  `<fonts count="2"><font><sz val="11"/><name val="Tahoma"/></font>` +
  `<font><b/><sz val="11"/><name val="Tahoma"/></font></fonts>` +
  `<fills count="3"><fill><patternFill patternType="none"/></fill>` +
  `<fill><patternFill patternType="gray125"/></fill>` +
  `<fill><patternFill patternType="solid"><fgColor rgb="FFE5E7EB"/></patternFill></fill></fills>` +
  `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
  `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>` +
  `<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>` +
  `</styleSheet>`;

const workbookXml = (sheetName: string) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ` +
  `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
  `<sheets><sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/></sheets>` +
  `</workbook>`;

/* ------------------------------ zip (STORE) ------------------------------- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(data: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++)
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files: { name: string; data: Uint8Array }[]) {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const size = f.data.length;

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); // local file header
    local.setUint16(4, 20, true); // version needed
    local.setUint16(6, 0x0800, true); // flag: ชื่อไฟล์เป็น UTF-8
    local.setUint16(8, 0, true); // STORE (ไม่บีบอัด)
    local.setUint32(14, crc, true);
    local.setUint32(18, size, true);
    local.setUint32(22, size, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, f.data);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); // central directory header
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, size, true);
    cd.setUint32(24, size, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);

    offset += 30 + name.length + size;
  }

  const cdSize = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); // end of central directory
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);

  return new Blob(
    [...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[],
    {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  );
}

type XlsxOptions = {
  /** ช่องใต้หัวตารางเป็นแบบ Text: พิมพ์เลขที่ขึ้นต้นด้วย 0 แล้วไม่หาย (ใช้กับไฟล์ต้นแบบ) */
  textColumns?: boolean;
};

/** สร้างไฟล์ .xlsx (sheet เดียว) เป็น Blob */
export function buildXlsx<T>(
  sheetName: string,
  columns: XlsxColumn<T>[],
  rows: T[],
  { textColumns = false }: XlsxOptions = {},
): Blob {
  const files: [string, string][] = [
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", workbookXml(sheetTitle(sheetName))],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", sheetXml(columns, rows, textColumns)],
  ];
  return zip(files.map(([name, xml]) => ({ name, data: enc.encode(xml) })));
}

/** วันที่วันนี้ (เวลาเครื่องผู้ใช้) สำหรับใส่ในชื่อไฟล์ */
const todayStamp = () => new Date().toLocaleDateString("en-CA");

/** สร้างแล้วดาวน์โหลดทันที ชื่อไฟล์ = "<ชื่อ>-YYYY-MM-DD.xlsx" */
/**
 * เรียงแถวจากเก่าไปใหม่สำหรับ export (ไม่ขึ้นกับการเรียงที่เลือกในตาราง)
 * date = วันที่ของแถว (เช่น วันที่เบิก) ไม่ส่ง = ใช้ลำดับที่บันทึกเข้าระบบ (id)
 */
export const oldestFirst = <T extends { id: number }>(rows: T[], date?: (row: T) => string | null) =>
  [...rows].sort((a, b) => {
    const da = date?.(a) ?? "";
    const db = date?.(b) ?? "";
    return da < db ? -1 : da > db ? 1 : a.id - b.id;
  });

export function downloadXlsx<T>(
  name: string,
  columns: XlsxColumn<T>[],
  rows: T[],
  options?: XlsxOptions,
) {
  const blob = buildXlsx(name, columns, rows, options);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}-${todayStamp()}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // ให้เบราว์เซอร์เริ่มดาวน์โหลดก่อนค่อยคืนหน่วยความจำ
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
