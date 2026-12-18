# IT_Assignments_chanmr

ระบบจัดการอุปกรณ์ IT: ทะเบียนพนักงาน/อุปกรณ์, ใบเบิก–ใบรับ, จับคู่อุปกรณ์กับพนักงาน, log in ด้วย LINE

## โครงสร้าง

```
mrm/
├── apps/
│   ├── api/                    Backend — Fastify 5 + MySQL (TypeScript)
│   │   └── src/
│   │       ├── server.ts       จุดเริ่มต้น: plugin, hook, ลงทะเบียน route
│   │       ├── db/             การเชื่อมต่อ (index.ts) และ migration อัตโนมัติ (migrate.ts)
│   │       ├── routes/         endpoint แยกตามเรื่อง (auth, employees, devices, assignments, requests, profile, settings)
│   │       └── lib/            ตัวช่วย: สิทธิ์/session, activity log, LINE, ไฟล์อัปโหลด, cleanup
│   │
│   └── web/                    Frontend — Next.js 16 (App Router)
│       ├── app/                เฉพาะ route (page.tsx, error.tsx, layout.tsx) ดึงข้อมูลแล้วส่งต่อให้ features
│       ├── features/           หน้าจอแต่ละเรื่อง (client component)
│       │   ├── auth/           log in, ผูกบัญชี LINE
│       │   ├── devices/  employees/  pairing/  matched/  profile/  settings/
│       │   ├── requests/       ยื่นใบเบิก, รายการของฉัน, เอกสารใบเบิก/ใบรับ (documents/)
│       │   └── request-handling/  IT อนุมัติคำขอ, เลือกอุปกรณ์
│       ├── components/
│       │   ├── layout/         โครงหน้า (dashboard-shell, auth-shell, เมนู, โลโก้)
│       │   └── ui/             คอมโพเนนต์ใช้ซ้ำ (dialog, form, icon, ตาราง, lightbox, editor)
│       ├── hooks/              React hooks ใช้ร่วมกัน
│       ├── lib/                API client, server-api, ค่าคงที่, utils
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

แก้โครงสร้าง DB: แก้ทั้ง `database/init/01-schema.sql` และเพิ่มใน `MIGRATIONS` ของ `apps/api/src/db/migrate.ts`
