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
| Standalone (ไม่ใช้ Docker) | `OUT_DIR=C:/mrm/build bash scripts/build-standalone.sh` → ดู `build/DEPLOY.md` |

ติดตั้ง production ครั้งแรก (DB ว่าง): ตั้ง `SETUP_CODE` ใน `.env` (อย่างน้อย 12 ตัวอักษร) แล้วเปิด `/setup` เพื่อสร้างพนักงาน IT คนแรก หน้านี้ปิดเองเมื่อมี IT แล้ว

การเข้ารหัส (production): browser → เว็บ ใช้ https ที่ reverse proxy · เว็บ → API ใช้ https · API → DB ใช้ TLS โดย service `certs` สร้างใบรับรองภายในให้เองตอนเปิดครั้งแรก (`scripts/make-certs.sh`)

ข้อมูลที่เข้ารหัสก่อนเก็บ (AES-256-GCM): เบอร์โทร, TeamViewer ID, หมายเหตุอุปกรณ์, ไฟล์เอกสารที่เซ็น ด้วย `DATA_ENCRYPTION_KEY` (production ต้องตั้ง) วิธีเปลี่ยนกุญแจอยู่ใน `apps/api/src/lib/crypto.ts`

สำรองข้อมูล production แบบเข้ารหัส: ตั้ง `BACKUP_PASSWORD` ใน `.env` แล้วรัน `COMPOSE_FILE=docker-compose.prod.yml bash scripts/backup.sh` (วิธีเปิดไฟล์และกู้คืนอยู่ในหัวไฟล์สคริปต์)

แก้โครงสร้าง DB: แก้ทั้ง `database/init/01-schema.sql` และเพิ่มใน `MIGRATIONS` ของ `apps/api/src/db/migrate.ts`

## นำขึ้น server (เริ่มฐานข้อมูลใหม่)

```bash
OUT_DIR=C:/mrm/build bash scripts/build-standalone.sh   # ชุดไม่ใช้ Docker ที่ build/ + release/mrm-standalone-<วันที่>.tar.gz
```

คู่มือติดตั้งทีละขั้น (Ubuntu และ Windows ไม่ใช้ Docker) คือ `build/DEPLOY.md` สร้างจาก `scripts/native/DEPLOY.md` (แก้คู่มือที่ไฟล์นั้น)
ไฟล์ช่วยติดตั้งอยู่ใน `scripts/native/`: ตัวช่วยตั้งค่า `setup.mjs` (สร้าง .env, SQL สร้าง DB, Caddyfile), systemd, งานสำรองของ Windows, `backup.sh`

prod ที่รันด้วย Docker บนเครื่องพัฒนาอยู่ที่ `build-docker/`: `DOCKER=1 OUT_DIR=C:/mrm/build-docker bash scripts/build-standalone.sh`
แล้ว `cd build-docker && WEB_PORT=3100 docker compose up -d --build` (สำรองก่อนด้วย `bash backup.sh` ในโฟลเดอร์นั้น)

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
