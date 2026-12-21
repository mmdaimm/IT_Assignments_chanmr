/* ========================================================================== */
/* อ่านไฟล์ Excel (.xlsx) ในเบราว์เซอร์ โดยไม่ใช้ไลบรารีภายนอก (คู่กับ lib/xlsx.ts)     */
/* อ่านเฉพาะ sheet แรก (สูตรใช้ผลลัพธ์ที่ Excel บันทึกไว้)                            */
/* ========================================================================== */

/** ช่องหนึ่งช่อง: numeric = Excel เก็บเป็นตัวเลข (เลข 0 ข้างหน้าหายไปแล้ว) */
export type SheetCell = { text: string; numeric?: true; error?: true };
/** แถวหนึ่งแถว: number = เลขแถวใน Excel, cells = ช่องตามลำดับคอลัมน์ */
export type SheetRow = { number: number; cells: (SheetCell | undefined)[] };

const MAX_FILE_BYTES = 5 * 1024 * 1024;
// กันไฟล์ที่บีบอัดไว้เล็กแต่แตกออกมาใหญ่จนเบราว์เซอร์ค้าง
const MAX_XML_BYTES = 60 * 1024 * 1024;

const NOT_XLSX =
  "ไฟล์นี้ไม่ใช่ Excel แบบ .xlsx กรุณาเปิดใน Excel แล้วบันทึกเป็น .xlsx ก่อน";

/* ---------------------------------- zip ----------------------------------- */

type ZipEntry = { method: number; size: number; offset: number };

function zipEntries(view: DataView): Map<string, ZipEntry> {
  // หา "end of central directory" จากท้ายไฟล์ (มี comment ต่อท้ายได้ไม่เกิน 64 KB)
  let end = view.byteLength - 22;
  const stop = Math.max(0, end - 0xffff);
  while (end >= stop && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < stop) throw new Error(NOT_XLSX);

  const entries = new Map<string, ZipEntry>();
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error(NOT_XLSX);
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(
      new Uint8Array(view.buffer, at + 46, nameLength),
    );
    entries.set(name, {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      offset: view.getUint32(at + 42, true),
    });
    at +=
      46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

async function readEntry(view: DataView, { method, size, offset }: ZipEntry) {
  const start =
    offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
  const data = new Uint8Array(view.buffer as ArrayBuffer, start, size);
  if (method === 0) return new TextDecoder().decode(data);
  if (method !== 8) throw new Error(NOT_XLSX);

  const reader = new Blob([data])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .getReader();
  const decoder = new TextDecoder();
  let text = "";
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    total += value.length;
    if (total > MAX_XML_BYTES) {
      await reader.cancel();
      throw new Error("ไฟล์มีข้อมูลมากเกินไป กรุณาแบ่งเป็นหลายไฟล์");
    }
    text += decoder.decode(value, { stream: true });
  }
}

/* ---------------------------------- xml ----------------------------------- */

function parseXml(xml: string) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) throw new Error(NOT_XLSX);
  return doc;
}

/** หา tag โดยไม่สนใจ namespace (บางโปรแกรมเขียนเป็น x:row) */
const tags = (node: Document | Element, name: string) =>
  Array.from(node.getElementsByTagNameNS("*", name));

/** ข้อความในช่อง รวมทุกส่วนที่จัดรูปแบบต่างกัน แต่ไม่รวมคำอ่าน (rPh) */
const richText = (node: Element) =>
  tags(node, "t")
    .filter((t) => t.parentElement?.localName !== "rPh")
    .map((t) => t.textContent ?? "")
    .join("");

/** "AB12" → 27 (0 = A) */
function columnIndex(ref: string) {
  let n = 0;
  for (const ch of ref) {
    const c = ch.charCodeAt(0) - 64;
    if (c < 1 || c > 26) break;
    n = n * 26 + c;
  }
  return n - 1;
}

// เลขรูปแบบมาตรฐานของ Excel ที่เป็นวันที่ (27-36, 50-58 ของเอเชียตะวันออก, 71-81 ไทย)
const DATE_FORMATS = [[14, 22], [27, 36], [50, 58], [71, 81]];

/** style ไหนแสดงผลเป็นวันที่ (Excel เก็บวันที่เป็นตัวเลข ต้องดูจาก style) */
function dateStyles(doc: Document | null): boolean[] {
  const cellXfs = doc && tags(doc, "cellXfs")[0];
  if (!cellXfs) return [];
  const custom = new Map(
    tags(doc, "numFmt").map((f) => [
      Number(f.getAttribute("numFmtId")),
      f.getAttribute("formatCode") ?? "",
    ]),
  );
  return tags(cellXfs, "xf").map((xf) => {
    const id = Number(xf.getAttribute("numFmtId"));
    if (DATE_FORMATS.some(([from, to]) => id >= from && id <= to)) return true;
    // ตัดข้อความในเครื่องหมายคำพูดและ [สี/ภาษา] ออกก่อนดูว่ามีรหัสวัน/ปีหรือไม่ (bb = ปี พ.ศ.)
    const code = (custom.get(id) ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
    return /[yd]|b{2}/i.test(code);
  });
}

/** เลขวันที่ของ Excel → YYYY-MM-DD (null = ไม่ใช่วันที่) */
export function excelDate(serial: number, date1904 = false): string | null {
  const days = Math.floor(serial) + (date1904 ? 1462 : 0);
  const date = new Date(Date.UTC(1899, 11, 30) + days * 86_400_000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

/** อ่าน sheet แรก คืนเฉพาะแถวที่มีข้อมูล */
export async function readXlsx(file: File): Promise<SheetRow[]> {
  if (file.size > MAX_FILE_BYTES) throw new Error("ไฟล์ใหญ่เกิน 5 MB");
  const view = new DataView(await file.arrayBuffer());
  if (view.byteLength >= 8 && view.getUint32(0) === 0xd0cf11e0) {
    throw new Error(
      "เปิดไฟล์นี้ไม่ได้ อาจเป็น Excel รุ่นเก่า (.xls) หรือตั้งรหัสผ่านไว้ กรุณาบันทึกเป็น .xlsx ที่ไม่มีรหัสผ่าน",
    );
  }
  if (view.byteLength < 22 || view.getUint32(0, true) !== 0x04034b50) {
    throw new Error(NOT_XLSX);
  }
  try {
    return await readSheet(view);
  } catch (err) {
    // RangeError/TypeError = ไฟล์เสียหรือถูกตัด
    if (err instanceof RangeError || err instanceof TypeError) {
      throw new Error("ไฟล์เสียหาย เปิดอ่านไม่ได้");
    }
    throw err;
  }
}

async function readSheet(view: DataView): Promise<SheetRow[]> {
  const entries = zipEntries(view);
  const open = async (path: string) => {
    const entry = entries.get(path);
    return entry ? parseXml(await readEntry(view, entry)) : null;
  };

  // ไฟล์ของ sheet แรกอ้างผ่าน workbook.xml → workbook.xml.rels
  const workbook = await open("xl/workbook.xml");
  if (!workbook) throw new Error(NOT_XLSX);
  const relId = Array.from(tags(workbook, "sheet")[0]?.attributes ?? []).find(
    (a) => a.localName === "id" && a.prefix,
  )?.value;
  const rels = await open("xl/_rels/workbook.xml.rels");
  const target =
    rels &&
    tags(rels, "Relationship")
      .find((r) => r.getAttribute("Id") === relId)
      ?.getAttribute("Target");
  const path = !target
    ? "xl/worksheets/sheet1.xml"
    : target.startsWith("/")
      ? target.slice(1)
      : `xl/${target}`;
  const [data, strings, styles] = await Promise.all([
    open(path),
    open("xl/sharedStrings.xml"),
    open("xl/styles.xml"),
  ]);
  if (!data) throw new Error(NOT_XLSX);

  const shared = strings ? tags(strings, "si").map(richText) : [];
  const isDate = dateStyles(styles);
  const date1904 = ["1", "true"].includes(
    tags(workbook, "workbookPr")[0]?.getAttribute("date1904") ?? "",
  );

  const cellOf = (c: Element): SheetCell | undefined => {
    const type = c.getAttribute("t");
    if (type === "inlineStr") return { text: richText(c) };
    const value = tags(c, "v")[0]?.textContent ?? "";
    if (value === "") return undefined;
    if (type === "s") return { text: shared[Number(value)] ?? "" };
    if (type === "str" || type === "d") return { text: value };
    if (type === "b") return { text: value === "1" ? "TRUE" : "FALSE" };
    if (type === "e") return { text: value, error: true };
    const n = Number(value);
    const date = isDate[Number(c.getAttribute("s") ?? 0)] && excelDate(n, date1904);
    return date ? { text: date } : { text: String(n), numeric: true };
  };

  let rowNumber = 0;
  return tags(data, "row")
    .map((row) => {
      // ไม่ระบุเลขแถว/ช่อง = ต่อจากตัวก่อนหน้า
      rowNumber = Number(row.getAttribute("r")) || rowNumber + 1;
      const cells: SheetRow["cells"] = [];
      let col = -1;
      for (const c of tags(row, "c")) {
        const ref = c.getAttribute("r");
        col = ref ? columnIndex(ref) : col + 1;
        cells[col] = cellOf(c);
      }
      return { number: rowNumber, cells };
    })
    .filter((row) => row.cells.some((c) => c?.text.trim()));
}
