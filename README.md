# IT_Assignments_chanmr

ระบบจัดการอุปกรณ์ IT: ทะเบียนพนักงาน/อุปกรณ์, ใบเบิก, จับคู่อุปกรณ์กับพนักงาน, บันทึกการใช้งาน, export Excel, log in ด้วย LINE

## โครงสร้าง

```
mrm/
├── apps/
│   ├── api/                    Backend — Fastify 5 + MySQL (TypeScript)
│   │   ├── src/
│   │   │   ├── server.ts       จุดเริ่มต้น: plugin, hook, ลงทะเบียน route
│   │   │   ├── db/             การเชื่อมต่อ (index.ts) และ migration อัตโนมัติ (migrate.ts)
│   │   │   ├── routes/         endpoint แยกตามเรื่อง (auth, employees, devices, assignments, requests, profile, settings, activity)
│   │   │   └── lib/            ตัวช่วย: สิทธิ์/session, activity log, LINE, ไฟล์อัปโหลด, cleanup
│   │   └── test/               system test ยิง API จริง (เก็บในเครื่องเท่านั้น ไม่อยู่ใน git)
│   │
│   └── web/                    Frontend — Next.js 16 (App Router)
│       ├── app/                เฉพาะ route (page.tsx, error.tsx, layout.tsx) ดึงข้อมูลแล้วส่งต่อให้ features
│       ├── features/           หน้าจอแต่ละเรื่อง (client component)
│       │   ├── auth/           log in, ผูกบัญชี LINE
│       │   ├── devices/  employees/  pairing/  matched/  profile/  settings/
│       │   ├── requests/       ยื่นใบเบิก, รายการของฉัน, เอกสารใบเบิก/ใบรับ (documents/)
│       │   ├── request-handling/  IT ออกใบเบิก/อนุมัติ, เลือกอุปกรณ์
│       │   └── activity/       บันทึกการใช้งาน (เฉพาะ IT)
│       ├── components/
│       │   ├── layout/         โครงหน้า (dashboard-shell, auth-shell, เมนู, โลโก้)
│       │   └── ui/             คอมโพเนนต์ใช้ซ้ำ (dialog, form, icon, ตาราง, lightbox, editor)
│       ├── hooks/              React hooks ใช้ร่วมกัน
│       ├── lib/                API client, server-api, ค่าคงที่, สร้างไฟล์ Excel (xlsx.ts, export-columns.ts)
│       └── proxy.ts            บังคับ log in ก่อนเข้าหน้า
│
├── database/
│   ├── init/01-schema.sql      โครงสร้างตารางทั้งหมด (dev + production)
│   └── seed/02-seed.sql        ข้อมูลตัวอย่าง — เฉพาะ dev
│
├── scripts/
│   └── build-standalone.sh     build แบบไม่ใช้ Docker → release/
│
├── docker-compose.yml          dev
├── docker-compose.prod.yml     production (project: mrm-prod)
└── .env.example                ตัวแปรที่ต้องตั้งใน .env
```

import ภายใน frontend ใช้ `@/` เสมอ (เช่น `@/components/ui/icons`, `@/features/devices/devices-view`)

## การรัน

| โหมด | คำสั่ง |
|---|---|
| Dev | `docker compose up -d db api` แล้ว `cd apps/web && npm run dev` → http://localhost:3000 |
| Production (Docker) | `docker compose -f docker-compose.prod.yml up -d --build` |
| Standalone (ไม่ใช้ Docker) | `bash scripts/build-standalone.sh [API_URL]` → ดู `release/mrm-standalone/DEPLOY.md` |

ติดตั้ง production ครั้งแรก (DB ว่าง): ตั้ง `SETUP_CODE` ใน `.env` (อย่างน้อย 12 ตัวอักษร) แล้วเปิด `/setup` เพื่อสร้างพนักงาน IT คนแรก หน้านี้ปิดเองเมื่อมี IT แล้ว

การเข้ารหัส (production): browser → เว็บ ใช้ https ที่ reverse proxy · เว็บ → API ใช้ https · API → DB ใช้ TLS โดย service `certs` สร้างใบรับรองภายในให้เองตอนเปิดครั้งแรก (`scripts/make-certs.sh`)

ข้อมูลที่เข้ารหัสก่อนเก็บ (AES-256-GCM): เบอร์โทร, TeamViewer ID, หมายเหตุอุปกรณ์, ไฟล์เอกสารที่เซ็น ด้วย `DATA_ENCRYPTION_KEY` (production ต้องตั้ง) วิธีเปลี่ยนกุญแจอยู่ใน `apps/api/src/lib/crypto.ts`

สำรองข้อมูล production แบบเข้ารหัส: ตั้ง `BACKUP_PASSWORD` ใน `.env` แล้วรัน `COMPOSE_FILE=docker-compose.prod.yml bash scripts/backup.sh` (วิธีเปิดไฟล์และกู้คืนอยู่ในหัวไฟล์สคริปต์)

แก้โครงสร้าง DB: แก้ทั้ง `database/init/01-schema.sql` และเพิ่มใน `MIGRATIONS` ของ `apps/api/src/db/migrate.ts`

## นำขึ้น server (เริ่มฐานข้อมูลใหม่)

```bash
OUT_DIR=C:/mrm/build bash scripts/build-standalone.sh   # ผลลัพธ์ + คู่มือ build/DEPLOY.md
```

ขั้นตอนเต็มอยู่ใน `DEPLOY.md` ของโฟลเดอร์ที่ build (สร้างจาก `scripts/build-standalone.sh` แก้คู่มือที่สคริปต์นี้) สรุปสิ่งที่ต้องเปลี่ยนจากเครื่องพัฒนา:

- **`.env` สร้างใหม่บน server ทุกค่า** ห้ามคัดลอกจากเครื่องที่ build
  - สุ่มใหม่: `MYSQL_ROOT_PASSWORD`, `MYSQL_PASSWORD`, `BACKUP_PASSWORD` (`openssl rand -hex 24`), `DATA_ENCRYPTION_KEY` (`openssl rand -base64 32`), `SETUP_CODE` (`openssl rand -hex 16` ใช้ครั้งแรกแล้วลบ)
  - จด `DATA_ENCRYPTION_KEY` และ `BACKUP_PASSWORD` เก็บไว้นอก server (หาย = กู้ข้อมูลที่เข้ารหัส/ไฟล์สำรองไม่ได้)
  - โดเมน: `CORS_ORIGIN=https://โดเมน`, `LINE_CALLBACK_URL=https://โดเมน/api/auth/line/callback`, `COOKIE_SECURE=true`
  - ห้ามตั้ง `DEV_LOGIN`
- **LINE Developers:** เพิ่ม Callback URL ของโดเมนจริง และเปลี่ยนสถานะช่องเป็น Published (Developing = log in ได้เฉพาะ admin/tester)
- **ไม่ใช้ Docker:** ตั้งเขตเวลา MySQL เป็น `+07:00` ไม่งั้นเวลาที่ DB บันทึกคลาด 7 ชั่วโมง
- **firewall:** รับจากภายนอกเฉพาะ 80, 443 และ SSH
- **reverse proxy HTTPS** ส่งต่อไปที่หน้าเว็บ (127.0.0.1), `client_max_body_size 32m`, ไม่เปิด port 4000 / 3306 ออกนอกเครื่อง
- **IT คนแรก:** เปิด `https://โดเมน/setup` ด้วย `SETUP_CODE` แล้วลบค่านี้ออก
- **สติกเกอร์ QR:** พิมพ์หลังตั้งโดเมนจริงแล้ว (URL ใน QR มาจาก `CORS_ORIGIN`)
- **สำรองข้อมูล:** cron รัน `backup.sh` ทุกวัน ลบไฟล์เก่ากว่า 30 วัน ส่งสำเนาออกนอก server และทดลองกู้คืนบนเครื่องทดสอบอย่างน้อย 1 ครั้ง
- **ตรวจหลังติดตั้ง:** `https://โดเมน/api/health` ต้องได้ `{"status":"ok","db":"up"}`

## ทดสอบทั้งระบบ

```bash
docker compose up -d db api      # ต้องเปิด API + DB ของ dev ไว้ก่อน (AUTH_ENABLED=true)
cd apps/api && npm run test:system
```

- ยิง API จริงที่ http://127.0.0.1:4000 ครอบคลุม log in/สิทธิ์, พนักงาน, อุปกรณ์/รูป, ตั้งค่า, ใบเบิกทุกขั้นตอน, จับคู่, บันทึกการใช้งาน
- สร้างข้อมูลทดสอบเอง (รหัสขึ้นต้น `ZZT-`) แล้วลบทิ้งทั้งหมดตอนจบ รวมไฟล์ที่อัปโหลด (ผ่าน `docker exec`) ไม่แตะข้อมูลอื่น
- ไม่ยอมรันถ้า `NODE_ENV=production` หรือ API ไม่ได้อยู่ในเครื่องนี้
- ควรรันทุกครั้งหลังแก้ API ก่อน commit
- ไฟล์ทดสอบ (`apps/api/test/`) อยู่ใน `.gitignore` เก็บไว้ในเครื่องที่พัฒนาเท่านั้น clone ใหม่จะไม่มีไฟล์นี้
