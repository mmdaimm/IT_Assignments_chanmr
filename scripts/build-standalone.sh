#!/usr/bin/env bash
# build ชุดติดตั้งของระบบ
#
# แบบไม่ใช้ Docker (ค่าเริ่มต้น): ชุดติดตั้งสำหรับ server Ubuntu หรือ Windows ตามคู่มือ DEPLOY.md
#   bash scripts/build-standalone.sh [API_URL]
#   ผลลัพธ์: release/mrm-standalone/ และ release/mrm-standalone-<วันที่>.tar.gz
#     frontend/  หน้าเว็บ (Next.js standalone)     api/  API (มี node_modules แล้ว)
#     database/  01-schema.sql                      native/  ตัวช่วยตั้งค่า, SQL สร้าง DB, Caddy, systemd
#     backup.sh  สำรองข้อมูล                        DEPLOY.md  คู่มือติดตั้งทีละขั้น (scripts/native/DEPLOY.md)
#
#   OUT_DIR=C:/mrm/build bash scripts/build-standalone.sh   วางชุดที่โฟลเดอร์อื่น (ยังทำ tar.gz ไว้ใน release/)
#
# แบบ Docker (prod ที่รันบนเครื่องพัฒนา ในโฟลเดอร์ build-docker/):
#   DOCKER=1 OUT_DIR=C:/mrm/build-docker bash scripts/build-standalone.sh [API_URL]
#   วางผลลัพธ์ที่ OUT_DIR (ไม่ทำ tar.gz) พร้อม docker-compose.yml และเก็บ .env เดิมในโฟลเดอร์นั้นไว้
#
#   API_URL  ที่อยู่ของ API ที่หน้าเว็บเรียก (ค่าเริ่มต้น http://127.0.0.1:4000 = API อยู่เครื่องเดียวกัน)
#            ค่านี้ถูกฝังตอน build ถ้าเปลี่ยนต้อง build ใหม่
#
# ไม่มีไฟล์ .env หรือรหัสผ่านในชุดติดตั้ง (สร้างบน server) ยกเว้น .env ที่สร้างไว้เองในโฟลเดอร์ OUT_DIR แบบ Docker
set -euo pipefail

API_URL="${1:-http://127.0.0.1:4000}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FRONT="$ROOT/apps/web"
API="$ROOT/apps/api"
OUT="${OUT_DIR:-$ROOT/release/mrm-standalone}"
STAMP="$(date +%Y%m%d-%H%M)"
PKG="mrm-standalone-$STAMP.tar.gz"
MODE=native
if [ "${DOCKER:-}" = 1 ]; then MODE=docker; fi
# กันลบไฟล์ Docker ของชุดที่รันอยู่ (เช่น build/ ของ prod) ด้วยการ build แบบไม่ใช้ Docker ทับ
if [ "$MODE" = native ] && [ -f "$OUT/docker-compose.yml" ]; then
  echo "$OUT เป็นชุดแบบ Docker (มี docker-compose.yml) ถ้าตั้งใจ build ชุด Docker ให้สั่งด้วย DOCKER=1" >&2
  echo "ถ้าจะ build ชุดไม่ใช้ Docker ให้เลือก OUT_DIR อื่น หรือไม่ตั้ง OUT_DIR" >&2
  exit 1
fi
# กลับกัน: ไม่ build ชุด Docker ทับชุดไม่ใช้ Docker (เช่น build/)
if [ "$MODE" = docker ] && [ -d "$OUT/native" ]; then
  echo "$OUT เป็นชุดแบบไม่ใช้ Docker (มีโฟลเดอร์ native) ชุด Docker ของ prod อยู่ที่ C:/mrm/build-docker" >&2
  exit 1
fi
# เลข commit ของโค้ดที่ build (มีไฟล์แก้ค้างที่ยังไม่ commit = ต่อท้าย -dirty) ใส่ในคู่มือให้รู้ว่าเวอร์ชันไหน
COMMIT="$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo unknown)"
if [ -n "$(git -C "$ROOT" status --porcelain 2>/dev/null)" ]; then COMMIT="$COMMIT-dirty"; fi

echo "==> ชุดติดตั้งแบบ $MODE · API_URL = $API_URL"
# .env ที่ตั้งไว้ในโฟลเดอร์ผลลัพธ์ (ใช้กับ docker-compose.yml ข้างใน) เก็บไว้ ไม่ลบตอน build ใหม่
KEEP_ENV=""
if [ -f "$OUT/.env" ]; then KEEP_ENV="$(mktemp)"; cp "$OUT/.env" "$KEEP_ENV"; fi
rm -rf "$OUT"
mkdir -p "$OUT/frontend" "$OUT/api" "$OUT/database"
if [ "$MODE" = native ]; then mkdir -p "$OUT/native"; fi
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
# แนบทั้งตัวของ Linux x64 (Docker / server Linux) และ Windows x64 (server Windows ไม่ใช้ Docker)
# sharp เลือกตัวที่ตรงกับเครื่องที่รันเอง
SHARP_VERSION="$(cd "$FRONT" && node -p "JSON.parse(require('fs').readFileSync('node_modules/sharp/package.json','utf8')).version" 2>/dev/null || true)"
if [ -n "$SHARP_VERSION" ]; then
  echo "==> sharp $SHARP_VERSION สำหรับ Linux x64 และ Windows x64"
  rm -rf "$OUT/frontend/node_modules/sharp" "$OUT"/frontend/node_modules/@img/sharp-*
  mkdir -p "$OUT/frontend/node_modules/@img"
  for TARGET in "--os=linux --cpu=x64 --libc=glibc" "--os=win32 --cpu=x64"; do
    TMP="$(mktemp -d)"
    # shellcheck disable=SC2086
    (cd "$TMP" && npm init -y >/dev/null && npm install --no-save --no-audit --no-fund \
        $TARGET "sharp@$SHARP_VERSION" >/dev/null)
    cp -R "$TMP/node_modules/sharp" "$OUT/frontend/node_modules/"
    cp -R "$TMP"/node_modules/@img/. "$OUT/frontend/node_modules/@img/"
    rm -rf "$TMP"
  done
fi

# ตัวอย่างค่า env ของหน้าเว็บ (ติดตั้งแบบไม่ใช้ Docker: คัดลอกเป็น frontend/.env)
cat > "$OUT/frontend/.env.example" <<EOF_WEB
# หน้าเว็บ (Next.js) · รัน: node --env-file=.env server.js
NODE_ENV=production
NEXT_TELEMETRY_DISABLED=1
# ต้องตรงกับค่าที่ฝังตอน build (เปลี่ยนต้อง build ใหม่)
API_URL=$API_URL
# รับเฉพาะในเครื่อง ให้ reverse proxy (nginx) เป็นตัวรับจากภายนอก
HOSTNAME=127.0.0.1
PORT=3000
# ที่อยู่เว็บจริง ใส่ใน QR ของสติกเกอร์อุปกรณ์ (ค่าเดียวกับ CORS_ORIGIN ของ API ไม่มี / ท้าย)
PUBLIC_URL=https://it.example.com
EOF_WEB

# ---------------------------------------------------------------------- api
echo "==> build api (TypeScript)"
(cd "$API" && npm run build)
cp -R "$API/dist" "$OUT/api/dist"
cp "$API/package.json" "$API/package-lock.json" "$OUT/api/"
# ตัวอย่างค่า env ของ API สำหรับ production (ไม่ใช้ไฟล์ของ dev: ไฟล์นั้นปิดระบบ log in ไว้)
cat > "$OUT/api/.env.example" <<'EOF_API'
# API · ตัวอย่างค่าของ api/.env (ปกติไม่ต้องแก้เอง: node native/setup.mjs สร้าง api/.env ให้ครบ)
# รัน: node --env-file=.env dist/server.js
# production เปิดระบบ log in / cookie แบบ https / จำกัดจำนวนคำขอให้เอง ห้ามตั้ง AUTH_ENABLED=false
# ห้ามตั้ง DEV_LOGIN
NODE_ENV=production
TZ=Asia/Bangkok
# รับเฉพาะหน้าเว็บในเครื่องเดียวกัน (ต้องตรงกับ API_URL ของหน้าเว็บ)
HOST=127.0.0.1
PORT=4000

DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=it_support
DB_USER=it_support
DB_PASSWORD=
# เข้ารหัส API → DB: ไฟล์ CA ของ MySQL (คัดลอก ca.pem จาก data dir ของ MySQL มาไว้ที่ที่ API อ่านได้)
DB_SSL_CA=/etc/mrm/mysql-ca.pem
# ถ้า DB อยู่เครื่องเดียวกันและไม่ใช้ TLS: ลบ DB_SSL_CA แล้วเปิดบรรทัดนี้แทน
# DB_ALLOW_PUBLIC_KEY=true

# https://โดเมนของระบบ (ไม่มี / ท้าย)
CORS_ORIGIN=https://it.example.com
LINE_CHANNEL_ID=
LINE_CHANNEL_SECRET=
# ต้องตรงกับ Callback URL ใน LINE Developers ทุกตัวอักษร
LINE_CALLBACK_URL=https://it.example.com/api/auth/line/callback

# กุญแจเข้ารหัสเบอร์โทร TeamViewer หมายเหตุ เอกสารที่เซ็น: openssl rand -base64 32
# กุญแจหาย = ข้อมูลนี้กู้ไม่ได้ จดเก็บไว้นอก server แยกจากไฟล์สำรอง
DATA_ENCRYPTION_KEY=
# DATA_ENCRYPTION_OLD_KEYS=
# รหัสติดตั้ง IT คนแรก (หน้า /setup): openssl rand -hex 16 · สร้าง IT แล้วลบออก
SETUP_CODE=
# ที่เก็บรูปอุปกรณ์และเอกสารที่เซ็น: ไว้นอกโฟลเดอร์โปรแกรม อัปเดตเวอร์ชันแล้วไม่หาย
UPLOAD_DIR=/var/lib/mrm/uploads
# สำรองข้อมูล (backup.sh): รหัสเข้ารหัสไฟล์สำรอง อย่างน้อย 16 ตัว, ที่เก็บ, ลบไฟล์ที่เก่ากว่ากี่วัน
BACKUP_PASSWORD=
BACKUP_DIR=/var/backups/mrm
BACKUP_KEEP_DAYS=30
ACTIVITY_LOG_RETENTION_DAYS=365
EOF_API
# dependency ของ API เป็น JavaScript ล้วน (ไม่มี binary ตาม OS) ติดตั้งไปให้เลย ขึ้น host แล้วรันได้ทันที
(cd "$OUT/api" && npm ci --omit=dev --no-audit --no-fund >/dev/null)
# Docker เก็บไฟล์อัปโหลดใน volume ที่ต่อเข้า api/uploads · แบบไม่ใช้ Docker ใช้ UPLOAD_DIR นอกโฟลเดอร์โปรแกรม
if [ "$MODE" = docker ]; then mkdir -p "$OUT/api/uploads"; fi

# ----------------------------------------------------------------- database
cp "$ROOT/database/init/01-schema.sql" "$OUT/database/01-schema.sql"

if [ "$MODE" = docker ]; then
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
# คู่มือติดตั้งบน server (เริ่มฐานข้อมูลใหม่)

build เมื่อ: $STAMP · commit: $COMMIT · API_URL ที่ฝังในหน้าเว็บ: $API_URL
(หน้าเว็บกับ API ต้องอยู่เครื่องเดียวกัน ถ้าแยกเครื่องต้อง build ใหม่ด้วย API_URL ของเครื่อง API)

## สิ่งที่ต้องเตรียม
- โดเมนของระบบ พร้อมใบรับรอง HTTPS (เช่น Let's Encrypt ของ Plesk/nginx)
- ช่องทาง LINE Login ใน LINE Developers (Channel ID / Channel Secret)
- server ที่มี Docker + Docker Compose v2 (คำสั่ง docker compose ไม่มีขีด)
- ติดตั้งแบบไม่ใช้ Docker: ใช้ชุดติดตั้งอีกแบบ (build โดยไม่ตั้ง DOCKER=1) ซึ่งมีคู่มือของตัวเอง

## ข้อห้าม
- ห้ามคัดลอก .env จากเครื่องที่ build มาใช้ ให้สร้างใหม่บน server ทุกค่า (ในไฟล์มีรหัสผ่านของเครื่องนั้น)
- ห้ามตั้ง DEV_LOGIN (ทางเข้าพิเศษตอนพัฒนา) และห้ามนำข้อมูลตัวอย่าง (database/seed) หรือข้อมูลจากเครื่อง dev ขึ้น server
- ห้ามเปิด port 4000 (API) และ 3306 (DB) ออกนอกเครื่อง
  ตั้ง firewall ของ server ให้รับจากภายนอกเฉพาะ 80 (http), 443 (https) และ SSH

## 1. สร้างค่าความลับใหม่บน server
สุ่มใหม่ทุกค่า ไม่ใช้ซ้ำกับเครื่องอื่น แล้วจด BACKUP_PASSWORD และ DATA_ENCRYPTION_KEY เก็บไว้นอก server

| ค่า | สร้างด้วย | หมายเหตุ |
|---|---|---|
| MYSQL_ROOT_PASSWORD, MYSQL_PASSWORD | openssl rand -hex 24 | รหัสฐานข้อมูล |
| DATA_ENCRYPTION_KEY | openssl rand -base64 32 | เข้ารหัสเบอร์โทร TeamViewer หมายเหตุ และเอกสารที่เซ็น · กุญแจหาย = กู้ข้อมูลนี้ไม่ได้ · เก็บแยกจากไฟล์สำรอง |
| BACKUP_PASSWORD | openssl rand -hex 24 | เข้ารหัสไฟล์สำรอง · รหัสหาย = เปิดไฟล์สำรองไม่ได้ |
| SETUP_CODE | openssl rand -hex 16 | ใช้สร้างพนักงาน IT คนแรกครั้งเดียว (ข้อ 4) แล้วลบออก |

เปลี่ยน DATA_ENCRYPTION_KEY ภายหลัง (เช่น สงสัยว่ากุญแจรั่ว): ย้ายกุญแจเดิมไปไว้ที่ DATA_ENCRYPTION_OLD_KEYS
ใส่กุญแจใหม่ใน DATA_ENCRYPTION_KEY แล้วเปิด API ใหม่ ข้อมูลเดิมยังอ่านได้และถูกเข้ารหัสใหม่ให้เอง
ห้ามลบกุญแจเดิมทิ้งก่อนตรวจว่าใช้งานได้ และต้องเก็บไว้เปิดไฟล์สำรองที่ทำก่อนเปลี่ยนกุญแจ

## 2. ค่าที่ผูกกับโดเมน
| ค่า | ตั้งเป็น |
|---|---|
| CORS_ORIGIN | https://โดเมนของระบบ (ไม่มี / ท้าย) · ใช้เป็น URL ใน QR สติกเกอร์อุปกรณ์ด้วย |
| LINE_CALLBACK_URL | https://โดเมนของระบบ/api/auth/line/callback |
| COOKIE_SECURE | true (หรือไม่ตั้ง ค่าเริ่มต้น = true) |
| LINE_CHANNEL_ID, LINE_CHANNEL_SECRET | จาก LINE Developers |

ตั้งค่าใน LINE Developers (ช่อง LINE Login ของระบบ):
- Callback URL: ใส่ค่าเดียวกับ LINE_CALLBACK_URL ทุกตัวอักษร ไม่งั้น log in ไม่ได้
- สถานะช่อง: เปลี่ยนจาก Developing เป็น Published
  ถ้ายังเป็น Developing จะ log in ได้เฉพาะ admin/tester ของช่อง พนักงานคนอื่นเข้าไม่ได้เลย

## 3A. ติดตั้งด้วย Docker (แนะนำ)
1. คัดลอกโฟลเดอร์นี้ทั้งโฟลเดอร์ขึ้น server ยกเว้นไฟล์ .env
2. สร้าง .env จากตัวอย่าง แล้วใส่ค่าจากข้อ 1 และ 2 (MYSQL_DATABASE / MYSQL_USER ใช้ค่าในตัวอย่างได้)

       cp .env.example .env

   WEB_PORT = port ที่หน้าเว็บเปิดในเครื่อง (ค่าเริ่มต้น 3000 ผูกกับ 127.0.0.1 เท่านั้น)
3. เปิดระบบ (ครั้งแรก DB ว่าง: สร้างตารางจาก database/01-schema.sql และใบรับรองภายในให้เอง)

       docker compose up -d
       docker compose ps                   (ทุก service ต้อง Up / db ต้อง healthy)
       docker compose logs api | grep migrations    (ต้องเห็น "migrations ok")

4. ตั้ง reverse proxy ตามข้อ 5 ให้ส่งต่อไปที่ http://127.0.0.1:WEB_PORT

## 4. สร้างพนักงาน IT คนแรก
1. เปิด https://โดเมนของระบบ/setup กรอก SETUP_CODE และข้อมูลของคุณ แล้วเข้าใช้งานได้ทันที
2. ครั้งถัดไปเข้าด้วย LINE แล้วผูกบัญชีด้วยรหัสพนักงานและเบอร์โทรที่กรอกไว้
3. หน้านี้ปิดเองเมื่อมี IT ในระบบแล้ว ลบ SETUP_CODE ออกจาก .env แล้วเปิด API ใหม่
   (docker compose up -d)

## 5. reverse proxy (HTTPS)
- ส่งทุก request ของโดเมนไปที่หน้าเว็บ (http://127.0.0.1:3000 หรือ WEB_PORT ของแบบ Docker)
- client_max_body_size 32m (อัปโหลดรูปและเอกสารที่เซ็น)
- เปิดเฉพาะ https และให้ http (port 80) redirect ไป https เสมอ
- ส่ง IP จริงของผู้ใช้แบบทับค่าเดิม: proxy_set_header X-Forwarded-For \$remote_addr
  (ห้ามใช้ \$proxy_add_x_forwarded_for: ผู้ใช้ปลอม IP ใน log และหลบการจำกัดจำนวนคำขอได้)

## 6. หลังติดตั้ง
- ตรวจระบบ: เปิด https://โดเมนของระบบ/api/health ต้องได้ {"status":"ok","db":"up"}
- ทดสอบ: เปิดหน้าเว็บผ่าน https, log in ด้วย LINE (ด้วยบัญชีที่ไม่ใช่ admin ของช่อง LINE ด้วย),
  เพิ่มพนักงาน/อุปกรณ์ 1 รายการ
- สติกเกอร์ QR: พิมพ์หลังตั้ง CORS_ORIGIN เป็นโดเมนจริงแล้วเท่านั้น (สติกเกอร์ที่พิมพ์ตอนเป็น localhost ใช้ไม่ได้)
- ไฟล์มีข้อมูลพนักงานและลายเซ็น เปิดการเข้ารหัสดิสก์ของ server ด้วย

## 7. สำรองข้อมูลอัตโนมัติ (เข้ารหัส)
### Docker
ตั้ง BACKUP_PASSWORD ใน .env (ข้อ 1) แล้วเพิ่มใน crontab ของผู้ใช้ที่สั่ง docker ได้ (crontab -e)
สคริปต์อ่าน .env จากโฟลเดอร์ปัจจุบัน จึงต้อง cd เข้าโฟลเดอร์นี้ก่อน · ไฟล์สำรองเก็บที่ BACKUP_DIR

    # ทุกวัน 02:00 สำรอง DB + ไฟล์อัปโหลด
    0 2 * * *  cd /ที่อยู่/โฟลเดอร์นี้ && BACKUP_DIR=/ที่เก็บ/mrm-backup bash backup.sh >> /ที่เก็บ/mrm-backup/backup.log 2>&1
    # ทุกวัน 03:00 ลบไฟล์สำรองที่เก่ากว่า 30 วัน (สคริปต์ไม่ลบให้ ไม่ลบ = ดิสก์เต็ม)
    0 3 * * *  find /ที่เก็บ/mrm-backup -name '*.gpg' -mtime +30 -delete

### เก็บสำเนานอก server
ไฟล์ที่อยู่บน server เครื่องเดียว หายพร้อม server ได้ (ดิสก์เสีย ถูกโจมตี) ส่งออกทุกวันหลังสำรองเสร็จ เช่น

    # 04:00 ส่งไป server อื่นด้วย rsync ผ่าน SSH (ใช้ SSH key ไม่ต้องใส่รหัส)
    0 4 * * *  rsync -a /ที่เก็บ/mrm-backup/ ผู้ใช้@backup-host:/ที่เก็บ/mrm-backup/
    # หรือส่งขึ้น cloud ด้วย rclone (ตั้ง remote ก่อนด้วย rclone config)
    0 4 * * *  rclone copy /ที่เก็บ/mrm-backup ชื่อremote:mrm-backup

ไฟล์เข้ารหัสแล้ว แต่ห้ามเก็บ BACKUP_PASSWORD / DATA_ENCRYPTION_KEY ไว้ที่เดียวกับไฟล์สำรอง

### ทดลองกู้คืน (อย่างน้อย 1 ครั้งหลังติดตั้ง และทุกครั้งที่เปลี่ยนรหัส)
ไม่เคยลองกู้ = ไม่รู้ว่าไฟล์สำรองและรหัสใช้ได้จริง ทำบนเครื่องทดสอบ ไม่ใช่ server จริง (การกู้คืนเขียนทับข้อมูล):
1. คัดลอกโฟลเดอร์นี้ไปเครื่องทดสอบ ใช้ .env ชุดเดียวกับ server (DATA_ENCRYPTION_KEY และ BACKUP_PASSWORD ต้องตรง)
2. docker compose up -d แล้วรอจน db healthy
3. กู้คืนตามคำสั่งในหัวไฟล์ backup.sh (DB และไฟล์อัปโหลด)
4. เปิดหน้าเว็บ ตรวจว่ามีพนักงาน/อุปกรณ์ครบ เปิดเอกสารที่เซ็นได้ และเบอร์โทรอ่านออก
5. ลบชุดทดสอบทิ้ง (docker compose down -v บนเครื่องทดสอบเท่านั้น)

## 8. อัปเดตเป็นเวอร์ชันใหม่
1. สำรองข้อมูลก่อน (ข้อ 7)
2. build ใหม่ที่เครื่องพัฒนา (bash scripts/build-standalone.sh) แล้วคัดลอกโฟลเดอร์ขึ้นทับ
   ยกเว้น .env (ใช้ของเดิมบน server) · ข้อมูล DB และไฟล์อัปโหลดอยู่ใน volume ไม่หาย
   ห้ามสั่ง docker compose down -v (ลบข้อมูลทั้งหมด)
3. docker compose up -d --build
4. API ปรับโครงสร้าง DB ให้เองตอนเริ่ม (ตรวจ log ว่า "migrations ok" และ /api/health)
5. ตรวจเลข commit ในหัวคู่มือนี้ ว่าเป็นเวอร์ชันที่ตั้งใจจะขึ้น
EOF
else
# ------------------------------------------------- ติดตั้งแบบไม่ใช้ Docker (ค่าเริ่มต้น)
# ไฟล์ช่วยติดตั้งอยู่ใน scripts/native: ตัวช่วยตั้งค่า, SQL สร้าง DB, Caddy, systemd, งานสำรองของ Windows
cp "$ROOT"/scripts/native/{setup.mjs,create-db.sql,Caddyfile.example,mrm-api.service,mrm-web.service,backup-task.cmd} "$OUT/native/"
cp "$ROOT/scripts/native/backup.sh" "$OUT/backup.sh"
# ไฟล์ที่ใช้บน Linux ต้องเป็น LF (git บน Windows อาจแปลงเป็น CRLF ตอน checkout)
for f in "$OUT/backup.sh" "$OUT"/native/{setup.mjs,create-db.sql,Caddyfile.example,mrm-api.service,mrm-web.service}; do
  sed -i 's/\r$//' "$f"
done
# คู่มือ: เติมวันที่ build, commit, ชื่อไฟล์ชุดติดตั้ง
sed -e "s|{{STAMP}}|$STAMP|g" -e "s|{{COMMIT}}|$COMMIT|g" -e "s|{{PKG}}|$PKG|g" -e "s|{{API_URL}}|$API_URL|g" \
  "$ROOT/scripts/native/DEPLOY.md" > "$OUT/DEPLOY.md"
fi

# --------------------------------------------------------------- archive
echo
echo "เสร็จแล้ว: $OUT"
# ชุดไม่ใช้ Docker ทำไฟล์ tar.gz ไว้ส่งขึ้น server เสมอ (ชื่อตรงกับในคู่มือ) · ชุด Docker ไม่ต้องทำ
if [ "$MODE" = native ]; then
  mkdir -p "$ROOT/release"
  # เจ้าของไฟล์ = root (แตกด้วย sudo บน Linux แล้วไม่ได้ uid ของเครื่องที่ build)
  tar --owner=0 --group=0 --numeric-owner -C "$(dirname "$OUT")" -czf "$ROOT/release/$PKG" "$(basename "$OUT")"
  echo "  ไฟล์ชุดติดตั้ง: $ROOT/release/$PKG"
fi
