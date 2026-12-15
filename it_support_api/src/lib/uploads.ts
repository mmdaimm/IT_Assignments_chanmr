import fs from 'fs/promises';
import { mkdirSync } from 'fs';
import path from 'path';

// โฟลเดอร์ที่เปิดให้ดาวน์โหลดผ่าน /uploads/ (ตั้งใน server.ts)
export const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');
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
