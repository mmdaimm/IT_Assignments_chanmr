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
# ไม่มีไฟล์ .env หรือรหัสผ่านใน release (ตั้งค่าบน server เอง) ยกเว้น .env ที่สร้างไว้เองในโฟลเดอร์ OUT_DIR
set -euo pipefail

API_URL="${1:-http://127.0.0.1:4000}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FRONT="$ROOT/apps/web"
API="$ROOT/apps/api"
OUT="${OUT_DIR:-$ROOT/release/mrm-standalone}"
STAMP="$(date +%Y%m%d-%H%M)"

echo "==> API_URL = $API_URL"
# .env ที่ตั้งไว้ในโฟลเดอร์ผลลัพธ์ (ใช้กับ docker-compose.yml ข้างใน) เก็บไว้ ไม่ลบตอน build ใหม่
KEEP_ENV=""
if [ -f "$OUT/.env" ]; then KEEP_ENV="$(mktemp)"; cp "$OUT/.env" "$KEEP_ENV"; fi
rm -rf "$OUT"
mkdir -p "$OUT/frontend" "$OUT/api" "$OUT/database"
if [ -n "$KEEP_ENV" ]; then mv "$KEEP_ENV" "$OUT/.env"; fi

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

# ------------------------------------------------------------------ docker
# รันโฟลเดอร์นี้ด้วย Docker ได้เลย (ไม่ต้อง build image): docker compose up -d
cat > "$OUT/docker-compose.yml" <<'EOF'
# รันไฟล์ที่ build แล้วในโฟลเดอร์นี้ด้วย Docker (ไม่ build image ใช้ node image ตรง ๆ)
#   ตั้งค่า: cp .env.example .env แล้วแก้ค่า
#   เปิด:   docker compose up -d        ปิด: docker compose down   (ห้าม -v = ลบข้อมูล)
#
# - web ใช้ network เดียวกับ api: หน้าเว็บถูก build ให้เรียก API ที่ 127.0.0.1:4000
# - node:22-bookworm-slim (glibc) เพราะ sharp ที่แนบมาเป็นของ Linux glibc (ใช้ alpine ไม่ได้)
# - ข้อมูล DB และไฟล์อัปโหลดอยู่ใน volume ของโปรเจค mrm-standalone (build ใหม่แล้วไม่หาย)
name: mrm-standalone

services:
  # สร้างใบรับรอง TLS ภายในครั้งแรก แล้วจบการทำงาน (Exited (0) = ปกติ)
  certs:
    image: mysql:8.4
    user: root
    restart: "no"
    network_mode: none
    # ตัด \r ออก เผื่อไฟล์ถูก checkout บน Windows
    entrypoint: ["bash", "-c", "tr -d '\\r' < /make-certs.sh | bash -s"]
    volumes:
      - ./make-certs.sh:/make-certs.sh:ro
      - db_certs:/certs/db
      - api_certs:/certs/api
      - web_certs:/certs/web

  web:
    image: node:22-bookworm-slim
    working_dir: /app
    command: ["node", "server.js"]
    network_mode: "service:api"
    volumes:
      - ./frontend:/app
    environment:
      API_URL: http://127.0.0.1:4000
      # ที่อยู่เว็บจริงที่ใส่ใน QR ของสติกเกอร์ (ใช้ค่าเดียวกับ CORS_ORIGIN)
      PUBLIC_URL: ${CORS_ORIGIN:-}
      PORT: 3000
      HOSTNAME: 0.0.0.0
      NODE_ENV: production
      NEXT_TELEMETRY_DISABLED: 1
    depends_on:
      - api
    restart: unless-stopped

  api:
    image: node:22-bookworm-slim
    working_dir: /app
    command: ["node", "dist/server.js"]
    # port ของหน้าเว็บ (web ใช้ network ของ api จึงเปิด port ที่นี่) API ไม่เปิดออกนอก
    ports:
      - "127.0.0.1:${WEB_PORT:-3000}:3000"
    volumes:
      - ./api:/app
      - uploads_data:/app/uploads
      - api_certs:/certs:ro
    environment:
      NODE_ENV: production
      PORT: 4000
      # หน้าเว็บอยู่ network เดียวกับ API: รับเฉพาะ 127.0.0.1 ข้อมูลช่วงนี้จึงไม่ออก network เลย
      HOST: 127.0.0.1
      TZ: Asia/Bangkok
      DB_HOST: db
      DB_PORT: 3306
      DB_USER: ${MYSQL_USER:?ตั้ง MYSQL_USER ใน .env}
      DB_PASSWORD: ${MYSQL_PASSWORD:?ตั้ง MYSQL_PASSWORD ใน .env}
      DB_NAME: ${MYSQL_DATABASE:?ตั้ง MYSQL_DATABASE ใน .env}
      # เข้ารหัส API → DB (TLS) ใบรับรองจาก service certs
      DB_SSL_CA: /certs/ca.pem
      CORS_ORIGIN: ${CORS_ORIGIN:?ตั้ง CORS_ORIGIN ใน .env}
      LINE_CHANNEL_ID: ${LINE_CHANNEL_ID:?ตั้ง LINE_CHANNEL_ID ใน .env}
      LINE_CHANNEL_SECRET: ${LINE_CHANNEL_SECRET:?ตั้ง LINE_CHANNEL_SECRET ใน .env}
      LINE_CALLBACK_URL: ${LINE_CALLBACK_URL:?ตั้ง LINE_CALLBACK_URL ใน .env}
      COOKIE_SECURE: ${COOKIE_SECURE:-true}
      SETUP_CODE: ${SETUP_CODE:-}
      RATE_LIMIT_ENABLED: ${RATE_LIMIT_ENABLED:-true}
      DATA_ENCRYPTION_KEY: ${DATA_ENCRYPTION_KEY:?ตั้ง DATA_ENCRYPTION_KEY ใน .env (openssl rand -base64 32)}
      DATA_ENCRYPTION_OLD_KEYS: ${DATA_ENCRYPTION_OLD_KEYS:-}
      ACTIVITY_LOG_RETENTION_DAYS: ${ACTIVITY_LOG_RETENTION_DAYS:-365}
    depends_on:
      db:
        condition: service_healthy
    restart: unless-stopped

  db:
    image: mysql:8.4
    environment:
      MYSQL_ROOT_PASSWORD: ${MYSQL_ROOT_PASSWORD:?ตั้ง MYSQL_ROOT_PASSWORD ใน .env}
      MYSQL_DATABASE: ${MYSQL_DATABASE}
      MYSQL_USER: ${MYSQL_USER}
      MYSQL_PASSWORD: ${MYSQL_PASSWORD}
      TZ: Asia/Bangkok
    # require_secure_transport: ไม่รับการเชื่อมต่อผ่าน network ที่ไม่เข้ารหัส
    command: >-
      --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci
      --require-secure-transport=ON
      --ssl-ca=/certs/ca.pem --ssl-cert=/certs/cert.pem --ssl-key=/certs/key.pem
    depends_on:
      certs:
        condition: service_completed_successfully
    volumes:
      - db_data:/var/lib/mysql
      - db_certs:/certs:ro
      - ./database:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "mysqladmin ping -h localhost -uroot -p$$MYSQL_ROOT_PASSWORD"]
      interval: 10s
      timeout: 5s
      retries: 10
    restart: unless-stopped

volumes:
  db_certs:
  api_certs:
  web_certs:
  db_data:
  uploads_data:
EOF

cp "$ROOT/scripts/make-certs.sh" "$OUT/make-certs.sh"
cp "$ROOT/scripts/backup.sh" "$OUT/backup.sh"

cat > "$OUT/.env.example" <<'EOF'
# ค่าสำหรับ docker-compose.yml ในโฟลเดอร์นี้ (คัดลอกเป็น .env แล้วแก้)
MYSQL_ROOT_PASSWORD=
MYSQL_DATABASE=it_support
MYSQL_USER=it_support
MYSQL_PASSWORD=

LINE_CHANNEL_ID=
LINE_CHANNEL_SECRET=
# ต้องตรงกับ Callback URL ใน LINE Developers ทุกตัวอักษร
LINE_CALLBACK_URL=http://localhost:3000/api/auth/line/callback
CORS_ORIGIN=http://localhost:3000
# เปิดผ่าน https จริงให้เป็น true
COOKIE_SECURE=false
# รหัสติดตั้ง: ใช้สร้างพนักงาน IT คนแรกที่หน้า /setup ตอน DB ยังไม่มี IT (มีแล้วปิดเอง)
# อย่างน้อย 12 ตัวอักษร สุ่มได้ด้วย: openssl rand -hex 16 · ไม่ตั้ง = ปิด · ตั้งค่าเสร็จแล้วลบออกได้
SETUP_CODE=
# รหัสเข้ารหัสไฟล์สำรอง (scripts/backup.sh) อย่างน้อย 16 ตัว สุ่มได้ด้วย: openssl rand -hex 24
# จดเก็บไว้นอก server ด้วย: ถ้ารหัสหาย ไฟล์สำรองจะเปิดไม่ได้เลย
BACKUP_PASSWORD=
# กุญแจเข้ารหัสเบอร์โทร TeamViewer ID หมายเหตุ และไฟล์เอกสารที่เซ็น (production ต้องตั้ง)
# สร้างด้วย: openssl rand -base64 32 · ใช้คนละกุญแจกับ dev
# กุญแจหาย = ข้อมูลนี้กู้ไม่ได้ จดเก็บไว้นอก server แยกจากไฟล์สำรอง
# เปลี่ยนกุญแจ: ย้ายกุญแจเดิมไป DATA_ENCRYPTION_OLD_KEYS ใส่กุญแจใหม่ แล้วเปิด API ใหม่
DATA_ENCRYPTION_KEY=
# DATA_ENCRYPTION_OLD_KEYS=
# port ของหน้าเว็บบนเครื่องนี้
WEB_PORT=3000
EOF

# ------------------------------------------------------------------- docs
cat > "$OUT/DEPLOY.md" <<EOF
# ติดตั้งแบบ standalone (ไม่ใช้ Docker)

build เมื่อ: $STAMP · API_URL ที่ฝังในหน้าเว็บ: $API_URL
ต้องใช้ Node.js 20.9 ขึ้นไป และ MySQL 8 / MariaDB

## 1. ฐานข้อมูล
สร้าง DB + user แล้ว import \`database/01-schema.sql\` (ไม่มีข้อมูลตัวอย่าง)
พนักงาน IT คนแรกสร้างจากหน้าเว็บ (ทำหลังเปิดครบทุกข้อด้านล่างแล้ว):
1. ตั้ง SETUP_CODE ของ API เป็นรหัสสุ่มอย่างน้อย 12 ตัวอักษร (เช่น openssl rand -hex 16)
2. เปิด https://โดเมนของหน้าเว็บ/setup กรอกรหัสติดตั้งและข้อมูลของคุณ แล้วเข้าใช้งานได้ทันที
3. ครั้งถัดไปเข้าด้วย LINE แล้วผูกบัญชีด้วยรหัสพนักงานและเบอร์โทรที่กรอกไว้
หน้านี้ปิดเองเมื่อมี IT ในระบบแล้ว และลบ SETUP_CODE ออกได้

## 2. API (โฟลเดอร์ api/)
    cd api
    node dist/server.js        (node_modules ติดตั้งมาแล้ว)

ตัวแปร env ที่ต้องตั้ง (ดู api/.env.example):
- PORT=4000 (ต้องตรงกับ API_URL ข้างบน)
- NODE_ENV=production
- HOST=127.0.0.1 (รับเฉพาะหน้าเว็บในเครื่องเดียวกัน ข้อมูลช่วง เว็บ → API ไม่ออกนอกเครื่อง)
- DB_SSL_CA=/ที่อยู่/ca.pem ของ MySQL: เข้ารหัส API → DB (จำเป็นถ้า DB อยู่คนละเครื่อง)
  MySQL 8 สร้างไฟล์นี้ให้ใน data dir (ปกติ /var/lib/mysql/ca.pem) คัดลอกมาให้ API อ่านได้
- DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
- CORS_ORIGIN=https://โดเมนของหน้าเว็บ
- LINE_CHANNEL_ID, LINE_CHANNEL_SECRET
- LINE_CALLBACK_URL=https://โดเมนของหน้าเว็บ/api/auth/line/callback
- DATA_ENCRYPTION_KEY=กุญแจเข้ารหัสข้อมูล (ต้องตั้ง สร้างด้วย openssl rand -base64 32 จดเก็บไว้นอก server กุญแจหาย = กู้ข้อมูลไม่ได้)
- SETUP_CODE=รหัสติดตั้ง (ใช้ครั้งแรกครั้งเดียว ดูข้อ 1)
- (ไม่ต้องตั้ง) AUTH_ENABLED, COOKIE_SECURE: production เปิดให้เอง
- ACTIVITY_LOG_RETENTION_DAYS=365 (ไม่ตั้งก็ได้)

ไฟล์ที่อัปโหลดเก็บที่ api/uploads/ ต้องเขียนได้ และอยู่นอกโฟลเดอร์ที่เว็บเปิดให้โหลดตรง
อย่าลืมสำรองโฟลเดอร์นี้พร้อม DB

## 3. หน้าเว็บ (โฟลเดอร์ frontend/)
    cd frontend
    node server.js

ตัวแปร env ที่ต้องตั้ง:
- API_URL=$API_URL (หน้าฝั่ง server เรียก API ด้วยค่านี้ตอนรัน ต้องตรงกับตอน build)
- PUBLIC_URL=https://โดเมนของหน้าเว็บ (ใส่ใน QR ของสติกเกอร์อุปกรณ์)
- PORT=3000, HOSTNAME=127.0.0.1 (ให้ reverse proxy ของ Plesk/nginx ส่งต่อมา)
- NODE_ENV=production

## 4. reverse proxy (HTTPS)
ส่งทุก request ของโดเมนไปที่ http://127.0.0.1:3000 และตั้ง client_max_body_size 32m
เปิดเฉพาะ https และให้ http (port 80) redirect ไป https เสมอ
ห้ามเปิด port 4000 (API) และ 3306 (DB) ออกนอกเครื่อง
ให้ proxy ส่ง IP จริงของผู้ใช้ต่อมา (nginx: proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for)

## 5. สำรองข้อมูล (เข้ารหัส)
- รันด้วย Docker: ตั้ง BACKUP_PASSWORD ใน .env แล้วรัน  bash backup.sh
- ไม่ใช้ Docker: mysqldump ... | gzip | gpg --symmetric --cipher-algo AES256 -o db.sql.gz.gpg
ไฟล์มีข้อมูลพนักงานและลายเซ็น เก็บสำเนาไว้นอก server และเปิดการเข้ารหัสดิสก์ของ server ด้วย
EOF

# --------------------------------------------------------------- archive
echo
echo "เสร็จแล้ว: $OUT"
if [ -z "${OUT_DIR:-}" ]; then
  (cd "$ROOT/release" && tar -czf "mrm-standalone-$STAMP.tar.gz" mrm-standalone)
  echo "  $ROOT/release/mrm-standalone-$STAMP.tar.gz"
fi
