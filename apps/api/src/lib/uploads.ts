import fs from 'fs/promises';
import { mkdirSync } from 'fs';
import path from 'path';

// โฟลเดอร์ที่เปิดให้ดาวน์โหลดผ่าน /uploads/ (ตั้งใน server.ts)
// UPLOAD_DIR = เก็บไว้นอกโฟลเดอร์โปรแกรม (ติดตั้งแบบไม่ใช้ Docker: อัปเดตเวอร์ชันแล้วไฟล์ไม่หาย)
// ไม่ตั้ง = uploads/ ในโฟลเดอร์ที่รัน API
export const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR?.trim() || path.join(process.cwd(), 'uploads'));
export const DEVICE_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'devices');
mkdirSync(DEVICE_UPLOAD_DIR, { recursive: true });

// นามสกุลไฟล์ตั้งจากชนิดไฟล์เอง ไม่ใช้นามสกุลจากชื่อไฟล์ที่ผู้ใช้ส่งมา
// (กันอัปโหลด .html/.svg แล้วถูกเปิดเป็นหน้าเว็บ)
export const IMAGE_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

// ตรวจไบต์แรกของไฟล์ว่าเป็นรูปจริงตามที่อ้าง ไม่เชื่อ mimetype จาก client อย่างเดียว
export function looksLikeImage(mime: string, head: Buffer): boolean {
  switch (mime) {
    case 'image/jpeg':
      return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    case 'image/png':
      return head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case 'image/webp':
      return head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 8, 12) === 'WEBP';
    default:
      return false;
  }
}

/** แปลง URL แบบ /uploads/... เป็น path บนดิสก์ คืน null ถ้าชี้ออกนอก UPLOAD_ROOT */
function diskPathOf(publicUrl: string): string | null {
  const rel = publicUrl.replace(/^\/uploads\//, '');
  const full = path.resolve(UPLOAD_ROOT, rel);
  return full.startsWith(UPLOAD_ROOT + path.sep) ? full : null;
}

/** ลบไฟล์ที่อัปโหลด ไม่ error ถ้าไฟล์หายไปแล้ว */
export async function removeUpload(publicUrl: string | null | undefined) {
  if (!publicUrl) return;
  const full = diskPathOf(publicUrl);
  if (!full) return;
  await fs.rm(full, { force: true });
}

/* ------------------------ เอกสารใบขอเบิกที่เซ็นแล้ว ------------------------ */
// อยู่ใน volume เดียวกับรูปอุปกรณ์ (ไม่หายตอน rebuild) แต่ "ไม่เปิด" ผ่าน /uploads/
// (server.ts กันโฟลเดอร์นี้ไว้) ต้องโหลดผ่าน GET /requests/:id/signed ที่ตรวจสิทธิ์ก่อนเท่านั้น
// เพราะมีลายเซ็น: ผู้ขอกับแผนก IT เท่านั้นที่เปิดได้
export const REQUEST_UPLOAD_SUBDIR = 'requests';
export const REQUEST_UPLOAD_DIR = path.join(UPLOAD_ROOT, REQUEST_UPLOAD_SUBDIR);
mkdirSync(REQUEST_UPLOAD_DIR, { recursive: true });

/** ขนาดไฟล์เอกสารสูงสุด (สแกน PDF มักใหญ่กว่ารูปอุปกรณ์) */
export const SIGNED_DOC_MAX_BYTES = 8 * 1024 * 1024;

export const SIGNED_DOC_EXT: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
};

/** ตรวจไบต์แรกว่าเป็น PDF/รูปจริงตามที่อ้าง */
export function looksLikeSignedDoc(mime: string, head: Buffer): boolean {
  if (mime === 'application/pdf') return head.toString('ascii', 0, 5) === '%PDF-';
  return looksLikeImage(mime, head);
}
