/* ========================================================================== */
/* ตัดข้อมูลแฝงในรูปก่อนบันทึก (รูปจากมือถือมักมีพิกัด GPS ที่ถ่าย = บ้านพนักงาน)        */
/* - JPEG: ลบพิกัด GPS ใน EXIF (คงทิศการหมุนรูปไว้ ไม่งั้นรูปจากมือถือแสดงตะแคง)          */
/*         ลบ XMP, IPTC (Photoshop) และ comment                                      */
/* - PNG : ลบ chunk ข้อความ/EXIF/เวลา (tEXt zTXt iTXt eXIf tIME)                     */
/* - WebP: ลบ chunk EXIF และ XMP                                                    */
/* ไฟล์ที่อ่านโครงสร้างไม่ได้ คืนค่าเดิม (ตรวจชนิดไฟล์จากไบต์แรกมาก่อนแล้ว)             */
/* ========================================================================== */

const GPS_IFD_TAG = 0x8825;
/** ขนาดไบต์ของค่าแต่ละชนิดใน TIFF (index = type) */
const TIFF_TYPE_SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];

/** ลบพิกัด GPS ใน APP1 แบบ Exif (แก้ใน buffer ตรง ๆ ขนาดไม่เปลี่ยน) */
function wipeExifGps(seg: Buffer) {
  // seg = เนื้อหา APP1 เริ่มที่ "Exif\0\0" ตามด้วย TIFF header
  const t = 6;
  if (seg.length < t + 8) return;
  const order = seg.toString('ascii', t, t + 2);
  if (order !== 'II' && order !== 'MM') return;
  const le = order === 'II';
  const u16 = (o: number) => (le ? seg.readUInt16LE(o) : seg.readUInt16BE(o));
  const u32 = (o: number) => (le ? seg.readUInt32LE(o) : seg.readUInt32BE(o));
  const inRange = (o: number, n: number) => o >= 0 && o + n <= seg.length;

  const ifd0 = t + u32(t + 4);
  if (!inRange(ifd0, 2)) return;
  const count = u16(ifd0);
  for (let i = 0; i < count; i++) {
    const entry = ifd0 + 2 + i * 12;
    if (!inRange(entry, 12) || u16(entry) !== GPS_IFD_TAG) continue;
    const gps = t + u32(entry + 8);
    if (inRange(gps, 2)) {
      const n = u16(gps);
      // ลบค่าที่เก็บนอก entry (เช่น ละติจูด/ลองจิจูดแบบ rational) แล้วลบ entry ทั้งหมด
      for (let j = 0; j < n; j++) {
        const e = gps + 2 + j * 12;
        if (!inRange(e, 12)) break;
        const size = (TIFF_TYPE_SIZE[u16(e + 2)] ?? 0) * u32(e + 4);
        if (size > 4) {
          const at = t + u32(e + 8);
          if (inRange(at, size)) seg.fill(0, at, at + size);
        }
      }
      const end = Math.min(seg.length, gps + 2 + n * 12);
      seg.fill(0, gps, end);
    }
    // ชี้ GPS IFD ไปที่ 0 = ไม่มีพิกัด
    seg.fill(0, entry + 8, entry + 12);
  }
}

function stripJpeg(buf: Buffer): Buffer {
  const parts: Buffer[] = [buf.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return buf;
    const marker = buf[i + 1];
    // เริ่มข้อมูลภาพ (SOS) หรือจบไฟล์: ที่เหลือคัดลอกทั้งหมด
    if (marker === 0xda || marker === 0xd9) {
      parts.push(buf.subarray(i));
      return Buffer.concat(parts);
    }
    const len = buf.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > buf.length) return buf;
    const seg = buf.subarray(i, i + 2 + len);
    const body = seg.subarray(4);
    if (marker === 0xe1 && body.toString('latin1', 0, 6) === 'Exif\0\0') {
      const copy = Buffer.from(seg);
      wipeExifGps(copy.subarray(4));
      parts.push(copy);
    } else if (marker === 0xe1 || marker === 0xed || marker === 0xfe) {
      // XMP (APP1 อื่น), IPTC (APP13), comment: ไม่เก็บ
    } else {
      parts.push(seg);
    }
    i += 2 + len;
  }
  return buf;
}

const PNG_DROP = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);

function stripPng(buf: Buffer): Buffer {
  const parts: Buffer[] = [buf.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    const end = i + 12 + len;
    if (end > buf.length) return buf;
    if (!PNG_DROP.has(type)) parts.push(buf.subarray(i, end));
    i = end;
    if (type === 'IEND') return Buffer.concat(parts);
  }
  return buf;
}

function stripWebp(buf: Buffer): Buffer {
  const parts: Buffer[] = [];
  let i = 12;
  let vp8x: Buffer | null = null;
  while (i + 8 <= buf.length) {
    const type = buf.toString('latin1', i, i + 4);
    const len = buf.readUInt32LE(i + 4);
    const end = i + 8 + len + (len % 2);
    if (end > buf.length) return buf;
    if (type !== 'EXIF' && type !== 'XMP ') {
      const chunk = Buffer.from(buf.subarray(i, end));
      if (type === 'VP8X') vp8x = chunk;
      parts.push(chunk);
    }
    i = end;
  }
  if (i !== buf.length) return buf;
  // ปิด flag ว่ามี EXIF (0x08) / XMP (0x04)
  if (vp8x && vp8x.length > 8) vp8x[8] &= ~0x0c;
  const body = Buffer.concat(parts);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 'latin1');
  return Buffer.concat([header, body]);
}

/** คืนรูปที่ตัดข้อมูลแฝงแล้ว (ชนิดไฟล์ที่ไม่รู้จัก คืนค่าเดิม) */
export function stripImageMetadata(mime: string, buf: Buffer): Buffer {
  try {
    if (mime === 'image/jpeg') return stripJpeg(buf);
    if (mime === 'image/png') return stripPng(buf);
    if (mime === 'image/webp') return stripWebp(buf);
  } catch {
    // โครงสร้างเสีย: เก็บไฟล์เดิม (ผ่านการตรวจชนิดไฟล์มาแล้ว)
  }
  return buf;
}
