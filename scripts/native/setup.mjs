// ตัวช่วยตั้งค่าครั้งแรก (คู่มือ DEPLOY.md) · รัน: node native/setup.mjs
// ถามโดเมนและค่า LINE แล้วสร้างให้ครบ:
//   api/.env                     ค่าของ API (รหัสผ่าน DB กุญแจเข้ารหัส ฯลฯ สุ่มใหม่ทั้งหมด)
//   frontend/.env                ค่าของหน้าเว็บ
//   native/create-db-filled.sql  คำสั่งสร้างฐานข้อมูล (มีรหัสผ่าน DB: ใช้แล้วลบทิ้ง)
//   native/Caddyfile             ตั้งค่า HTTPS ของโดเมน
// ไม่เขียนทับ api/.env ที่มีอยู่แล้ว (กันกุญแจเดิมหาย = ข้อมูลที่เข้ารหัสไว้เปิดไม่ได้)
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, chmodSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(ROOT, ...p);
const WIN = process.platform === 'win32';

const API_ENV = at('api', '.env');
if (existsSync(API_ENV)) {
  console.log(`\nมีไฟล์ ${API_ENV} อยู่แล้ว ตัวช่วยนี้จะไม่เขียนทับ`);
  console.log('(ในไฟล์มีกุญแจเข้ารหัสข้อมูล ถ้าถูกเขียนทับ ข้อมูลที่เข้ารหัสไว้จะเปิดไม่ได้อีก)');
  console.log('ถ้าตั้งใจเริ่มใหม่จริงและยังไม่มีข้อมูลในระบบ ให้ลบ api/.env เองก่อนแล้วรันอีกครั้ง\n');
  process.exit(1);
}

// อ่านคำตอบทีละบรรทัดผ่านคิว (วางหลายบรรทัดพร้อมกันแล้วไม่หาย)
const rl = createInterface({ input: process.stdin });
const lines = [];
let waiting = null;
let closed = false;
rl.on('line', (line) => (waiting ? (waiting(line), (waiting = null)) : lines.push(line)));
rl.on('close', () => {
  closed = true;
  if (waiting) waiting(null);
});
const nextLine = (question) => {
  process.stdout.write(question);
  if (lines.length) return Promise.resolve(lines.shift());
  if (closed) return Promise.resolve(null);
  return new Promise((resolve) => (waiting = resolve));
};
const ask = async (question, check) => {
  for (;;) {
    const line = await nextLine(question);
    if (line === null) {
      console.log('\nยกเลิก: ยังไม่ได้สร้างไฟล์ใด ๆ');
      process.exit(1);
    }
    const answer = line.trim();
    if (!process.stdin.isTTY) console.log(answer);
    const error = check(answer);
    if (!error) return answer;
    console.log(`  ! ${error}`);
  }
};

console.log('\n=== ตั้งค่าระบบครั้งแรก ===\n');
const domain = (
  await ask('1) โดเมนของระบบ (เช่น it.example.com): ', (v) => {
    const d = v.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    return /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(d)
      ? null
      : 'ใส่เฉพาะชื่อโดเมน ไม่ต้องมี https:// เช่น it.example.com';
  })
)
  .replace(/^https?:\/\//i, '')
  .replace(/\/+$/, '')
  .toLowerCase();
const lineId = await ask('2) LINE Channel ID (ตัวเลข 10 หลัก): ', (v) =>
  /^\d{6,}$/.test(v) ? null : 'Channel ID เป็นตัวเลขล้วน คัดลอกจากหน้า Basic settings ของช่อง LINE Login',
);
const lineSecret = await ask('3) LINE Channel secret (32 ตัวอักษร): ', (v) =>
  /^[0-9a-f]{32}$/i.test(v) ? null : 'Channel secret เป็นตัวอักษร a-f และตัวเลข 32 ตัว คัดลอกจากหน้า Basic settings',
);
rl.close();

const hex = (n) => randomBytes(n).toString('hex');
const DB_PASSWORD = hex(24);
const DATA_ENCRYPTION_KEY = randomBytes(32).toString('base64');
const SETUP_CODE = hex(16);
const BACKUP_PASSWORD = hex(24);

// ที่อยู่ API ที่ฝังในหน้าเว็บตอน build (อยู่ใน frontend/.env.example)
const webExample = readFileSync(at('frontend', '.env.example'), 'utf8');
const API_URL = webExample.match(/^API_URL=(.+)$/m)?.[1].trim() ?? 'http://127.0.0.1:4000';
const API_PORT = new URL(API_URL).port || '4000';

// ใบรับรองของ MySQL สำหรับเข้ารหัส API → DB
let DB_SSL_CA = '/etc/mrm/mysql-ca.pem';
let caFound = true;
if (WIN) {
  const base = 'C:/ProgramData/MySQL';
  const dirs = existsSync(base) ? readdirSync(base).filter((d) => /^MySQL Server /.test(d)).sort() : [];
  const found = dirs.map((d) => `${base}/${d}/Data/ca.pem`).filter((f) => existsSync(f)).pop();
  caFound = Boolean(found);
  DB_SSL_CA = found ?? `${base}/MySQL Server 8.4/Data/ca.pem`;
}
// Windows: ข้อมูลอยู่ที่ C:/mrm-data (MRM_DATA ใช้เปลี่ยนที่อยู่ตอนทดสอบชุดติดตั้ง)
const WIN_DATA = (process.env.MRM_DATA || 'C:/mrm-data').replace(/\\/g, '/');
const UPLOAD_DIR = WIN ? `${WIN_DATA}/uploads` : '/var/lib/mrm/uploads';
const BACKUP_DIR = WIN ? `${WIN_DATA}/backup` : '/var/backups/mrm';

const apiEnv = `# ค่าของ API · สร้างโดย native/setup.mjs เมื่อ ${new Date().toLocaleString('th-TH')}
# ห้ามส่งไฟล์นี้ให้ใคร และห้ามลบ (มีกุญแจเข้ารหัสข้อมูล)
NODE_ENV=production
TZ=Asia/Bangkok
HOST=127.0.0.1
PORT=${API_PORT}

DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=it_support
DB_USER=it_support
DB_PASSWORD=${DB_PASSWORD}
DB_SSL_CA=${DB_SSL_CA}

CORS_ORIGIN=https://${domain}
LINE_CHANNEL_ID=${lineId}
LINE_CHANNEL_SECRET=${lineSecret}
LINE_CALLBACK_URL=https://${domain}/api/auth/line/callback

# กุญแจเข้ารหัสเบอร์โทร TeamViewer หมายเหตุ และเอกสารที่เซ็น · หาย = กู้ข้อมูลนี้ไม่ได้
DATA_ENCRYPTION_KEY=${DATA_ENCRYPTION_KEY}
# DATA_ENCRYPTION_OLD_KEYS=
# ใช้สร้างพนักงาน IT คนแรกที่หน้า /setup · สร้างเสร็จแล้วลบบรรทัดนี้ออก
SETUP_CODE=${SETUP_CODE}

UPLOAD_DIR=${UPLOAD_DIR}
# สำรองข้อมูล (backup.sh)
BACKUP_PASSWORD=${BACKUP_PASSWORD}
BACKUP_DIR=${BACKUP_DIR}
BACKUP_KEEP_DAYS=30
ACTIVITY_LOG_RETENTION_DAYS=365
`;

const webEnv = `# ค่าของหน้าเว็บ · สร้างโดย native/setup.mjs
NODE_ENV=production
NEXT_TELEMETRY_DISABLED=1
API_URL=${API_URL}
HOSTNAME=127.0.0.1
PORT=3000
PUBLIC_URL=https://${domain}
`;

const sql = readFileSync(at('native', 'create-db.sql'), 'utf8').replaceAll('เปลี่ยนรหัสผ่านนี้', DB_PASSWORD);
const caddy = readFileSync(at('native', 'Caddyfile.example'), 'utf8').replaceAll('it.example.com', domain);

writeFileSync(API_ENV, apiEnv, { mode: 0o600 });
writeFileSync(at('frontend', '.env'), webEnv, { mode: 0o640 });
writeFileSync(at('native', 'create-db-filled.sql'), sql, { mode: 0o600 });
writeFileSync(at('native', 'Caddyfile'), caddy);
if (!WIN) chmodSync(API_ENV, 0o600);
if (WIN) {
  for (const d of [UPLOAD_DIR, BACKUP_DIR, `${WIN_DATA}/logs`]) mkdirSync(d, { recursive: true });
}

console.log(`
สร้างไฟล์ตั้งค่าเรียบร้อย:
  ${API_ENV}
  ${at('frontend', '.env')}
  ${at('native', 'create-db-filled.sql')}   (ใช้สร้างฐานข้อมูล แล้วลบทิ้ง)
  ${at('native', 'Caddyfile')}
${WIN ? `  สร้างโฟลเดอร์ ${WIN_DATA}/uploads, backup, logs แล้ว\n` : ''}
================ จดค่าต่อไปนี้เก็บไว้นอกเครื่องนี้ (เช่น ตัวจัดการรหัสผ่าน) ================
DATA_ENCRYPTION_KEY = ${DATA_ENCRYPTION_KEY}
BACKUP_PASSWORD     = ${BACKUP_PASSWORD}
  ถ้าเครื่องนี้เสียและไม่มี 2 ค่านี้ จะกู้ข้อมูลจากไฟล์สำรองไม่ได้เลย
SETUP_CODE          = ${SETUP_CODE}
  ใช้ครั้งเดียวตอนสร้างพนักงาน IT คนแรก (หน้า https://${domain}/setup)
=====================================================================================
${caFound ? '' : `\nหมายเหตุ: ยังไม่พบไฟล์ ca.pem ของ MySQL ใส่ที่อยู่ไว้เป็น ${DB_SSL_CA}\nถ้าติดตั้ง MySQL ไว้ที่อื่น ให้แก้ DB_SSL_CA ใน api/.env ให้ตรง\n`}`);
