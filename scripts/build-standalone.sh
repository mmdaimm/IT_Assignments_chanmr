#!/usr/bin/env bash
# build โปรเจคแบบ standalone (ไม่ใช้ Docker) สำหรับขึ้น server เช่น Plesk
#
# ใช้: bash scripts/build-standalone.sh [API_URL]
#     OUT_DIR=C:/mrm/build bash scripts/build-standalone.sh   (วางผลลัพธ์ที่โฟลเดอร์อื่น ไม่ทำ tar.gz)
#   API_URL  ที่อยู่ของ API ที่หน้าเว็บเรียก (ค่าเริ่มต้น http://127.0.0.1:4000 = API อยู่เครื่องเดียวกัน)
#            ค่านี้ถูกฝังตอน build ถ้าเปลี่ยนต้อง build ใหม่
#
# ผลลัพธ์: release/mrm-standalone/ และ release/mrm-standalone-<วันที่>.tar.gz
#   frontend/  Next.js standalone: รันด้วย node server.js (ตั้ง API_URL, PORT ตอนรัน)
#   api/       Fastify (มี node_modules แล้ว): node dist/server.js
#   database/  01-schema.sql สำหรับสร้าง DB ใหม่ (ไม่มีข้อมูลตัวอย่าง)
#   DEPLOY.md  ขั้นตอนติดตั้งและตัวแปร env ที่ต้องตั้ง
#
# ไม่มีไฟล์ .env หรือรหัสผ่านใด ๆ ใน release (ตั้งค่าบน server เอง)
set -euo pipefail

API_URL="${1:-http://127.0.0.1:4000}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FRONT="$ROOT/apps/web"
API="$ROOT/apps/api"
OUT="${OUT_DIR:-$ROOT/release/mrm-standalone}"
STAMP="$(date +%Y%m%d-%H%M)"

echo "==> API_URL = $API_URL"
rm -rf "$OUT"
mkdir -p "$OUT/frontend" "$OUT/api" "$OUT/database"

# ---------------------------------------------------------------- frontend
echo "==> build frontend (Next.js standalone)"
(
  cd "$FRONT"
  # production build: ระบบ log in เปิดเสมอ
  NEXT_PUBLIC_AUTH_ENABLED=true API_URL="$API_URL" NEXT_TELEMETRY_DISABLED=1 npm run build
)
cp -R "$FRONT/.next/standalone/." "$OUT/frontend/"
mkdir -p "$OUT/frontend/.next"
cp -R "$FRONT/.next/static" "$OUT/frontend/.next/static"
cp -R "$FRONT/public" "$OUT/frontend/public"
# Next คัดลอก .env / .env.production ตอน build มาด้วย: ไม่เอาไปกับ release (ตั้งค่าบน server แทน)
rm -f "$OUT"/frontend/.env "$OUT"/frontend/.env.*

# sharp (ย่อรูปโลโก้ของ next/image) เป็น binary ตามระบบปฏิบัติการ
# build บน Windows จะได้ตัวของ Windows: ติดตั้งตัวของ Linux x64 แนบไปด้วย
SHARP_VERSION="$(cd "$FRONT" && node -p "JSON.parse(require('fs').readFileSync('node_modules/sharp/package.json','utf8')).version" 2>/dev/null || true)"
if [ -n "$SHARP_VERSION" ]; then
  echo "==> sharp $SHARP_VERSION สำหรับ Linux x64"
  TMP="$(mktemp -d)"
  (cd "$TMP" && npm init -y >/dev/null && npm install --no-save --no-audit --no-fund \
      --os=linux --cpu=x64 --libc=glibc "sharp@$SHARP_VERSION" >/dev/null)
  mkdir -p "$OUT/frontend/node_modules/@img"
  rm -rf "$OUT/frontend/node_modules/sharp" "$OUT"/frontend/node_modules/@img/sharp-win32-*
  cp -R "$TMP/node_modules/sharp" "$OUT/frontend/node_modules/sharp"
  cp -R "$TMP"/node_modules/@img/. "$OUT/frontend/node_modules/@img/"
  rm -rf "$TMP"
fi

# ---------------------------------------------------------------------- api
echo "==> build api (TypeScript)"
(cd "$API" && npm run build)
cp -R "$API/dist" "$OUT/api/dist"
cp "$API/package.json" "$API/package-lock.json" "$OUT/api/"
cp "$API/.env.example" "$OUT/api/.env.example"
# dependency ของ API เป็น JavaScript ล้วน (ไม่มี binary ตาม OS) ติดตั้งไปให้เลย ขึ้น host แล้วรันได้ทันที
(cd "$OUT/api" && npm ci --omit=dev --no-audit --no-fund >/dev/null)
mkdir -p "$OUT/api/uploads"

# ----------------------------------------------------------------- database
cp "$ROOT/database/init/01-schema.sql" "$OUT/database/01-schema.sql"

# ------------------------------------------------------------------- docs
cat > "$OUT/DEPLOY.md" <<EOF
# ติดตั้งแบบ standalone (ไม่ใช้ Docker)

build เมื่อ: $STAMP · API_URL ที่ฝังในหน้าเว็บ: $API_URL
ต้องใช้ Node.js 20.9 ขึ้นไป และ MySQL 8 / MariaDB

## 1. ฐานข้อมูล
สร้าง DB + user แล้ว import \`database/01-schema.sql\` (ไม่มีข้อมูลตัวอย่าง)
จากนั้นเพิ่มพนักงาน IT คนแรกเอง (ใช้ผูก LINE ครั้งแรก):

    INSERT INTO employees (employee_code, first_name, last_name, department, phone, status)
    VALUES ('รหัส', 'ชื่อ', 'นามสกุล', 'IT', 'เบอร์โทร', 'ACTIVE');

## 2. API (โฟลเดอร์ api/)
    cd api
    node dist/server.js        (node_modules ติดตั้งมาแล้ว)

ตัวแปร env ที่ต้องตั้ง (ดู api/.env.example):
- PORT=4000 (ต้องตรงกับ API_URL ข้างบน)
- NODE_ENV=production
- DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
- CORS_ORIGIN=https://โดเมนของหน้าเว็บ
- LINE_CHANNEL_ID, LINE_CHANNEL_SECRET
- LINE_CALLBACK_URL=https://โดเมนของหน้าเว็บ/api/auth/line/callback
- (ไม่ต้องตั้ง) AUTH_ENABLED, COOKIE_SECURE: production เปิดให้เอง
- ACTIVITY_LOG_RETENTION_DAYS=365 (ไม่ตั้งก็ได้)

ไฟล์ที่อัปโหลดเก็บที่ api/uploads/ ต้องเขียนได้ และอยู่นอกโฟลเดอร์ที่เว็บเปิดให้โหลดตรง
อย่าลืมสำรองโฟลเดอร์นี้พร้อม DB

## 3. หน้าเว็บ (โฟลเดอร์ frontend/)
    cd frontend
    node server.js

ตัวแปร env ที่ต้องตั้ง:
- API_URL=$API_URL (หน้าฝั่ง server เรียก API ด้วยค่านี้ตอนรัน ต้องตรงกับตอน build)
- PORT=3000, HOSTNAME=127.0.0.1 (ให้ reverse proxy ของ Plesk/nginx ส่งต่อมา)
- NODE_ENV=production

## 4. reverse proxy (HTTPS)
ส่งทุก request ของโดเมนไปที่ http://127.0.0.1:3000 และตั้ง client_max_body_size 10m
ห้ามเปิด port 4000 (API) และ 3306 (DB) ออกนอกเครื่อง
EOF

# --------------------------------------------------------------- archive
echo
echo "เสร็จแล้ว: $OUT"
if [ -z "${OUT_DIR:-}" ]; then
  (cd "$ROOT/release" && tar -czf "mrm-standalone-$STAMP.tar.gz" mrm-standalone)
  echo "  $ROOT/release/mrm-standalone-$STAMP.tar.gz"
fi
