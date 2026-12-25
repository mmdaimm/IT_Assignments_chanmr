-- =============================================================================
--  IT Equipment Assignment System : โครงสร้างฐานข้อมูล
--  ฐานข้อมูล : MySQL 8.4 · InnoDB · utf8mb4 / utf8mb4_unicode_ci
-- =============================================================================
--
--  การใช้งาน
--    - Docker รันไฟล์นี้ให้อัตโนมัติตอนสร้าง DB ครั้งแรก (volume ว่าง)
--    - ติดตั้งเองโดยไม่ใช้ Docker (เช่น Plesk / phpMyAdmin): import ไฟล์นี้ไฟล์เดียว
--    - ทุกตารางเป็น CREATE TABLE IF NOT EXISTS และค่าเริ่มต้นเป็น INSERT IGNORE
--      จึงรันซ้ำได้โดยไม่กระทบข้อมูลเดิม
--    - ข้อมูลตัวอย่างอยู่แยกที่ database/seed/02-seed.sql ใช้เฉพาะ dev ห้ามใช้กับ production
--
--  การแก้โครงสร้าง
--    API ตรวจและเพิ่มตาราง/คอลัมน์ที่ขาดให้เองตอนเริ่มทำงาน (apps/api/src/db/migrate.ts)
--    แก้โครงสร้างต้องแก้ทั้งไฟล์นี้ และเพิ่มรายการใน MIGRATIONS ของ migrate.ts
--
--  ข้อตกลง
--    - ชื่อ index      : uq_<ชื่อ> = UNIQUE · idx_<ตาราง>_<คอลัมน์> = index ทั่วไป · fk_<ชื่อ> = foreign key
--    - [เข้ารหัส]      : API เข้ารหัสก่อนเก็บ (apps/api/src/lib/crypto.ts) จึงใช้ VARCHAR(512) / MEDIUMTEXT
--    - [ไม่ทำ FK]      : เก็บ id และชื่อ ณ ตอนนั้นไว้ ลบพนักงาน/อุปกรณ์ได้โดยประวัติยังอยู่
--    - ชื่อ-นามสกุล    : VARCHAR(201) = first_name(100) + เว้นวรรค + last_name(100)
--
--  สารบัญ (เรียงตามลำดับที่ตารางอ้างอิงกัน)
--    1. ตั้งค่าระบบ               setting_options
--    2. พนักงานและการเข้าสู่ระบบ   employees, sessions, line_link_requests, line_link_attempts
--    3. อุปกรณ์                   devices, device_pictures
--    4. การจับคู่และการยืม         device_assignments, assignment_due_changes, due_extension_requests
--    5. ใบขออุปกรณ์               device_requests, device_request_items, device_upgrades
--    6. แจ้งเตือนในเว็บ            notifications
--    7. log การใช้งาน             activity_logs
-- =============================================================================

SET NAMES utf8mb4;


-- =============================================================================
-- 1. ตั้งค่าระบบ
-- =============================================================================

-- ตัวเลือกของ dropdown ที่แก้ได้จากหน้า Setting
CREATE TABLE IF NOT EXISTS setting_options (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category    ENUM('DEVICE_TYPE','DEPARTMENT','LOCATION','CPU','RAM','HDD','VGA','MONITOR','SOFTWARE') NOT NULL,
                                                         -- SOFTWARE = รายชื่อโปรแกรม
  value       VARCHAR(100) NOT NULL,
  has_specs   BOOLEAN      NOT NULL DEFAULT FALSE,       -- DEVICE_TYPE: ฟอร์มอุปกรณ์แสดงช่องสเปคคอม (CPU/RAM/VGA/HDD/TeamViewer)
  is_software BOOLEAN      NOT NULL DEFAULT FALSE,       -- DEVICE_TYPE: ซอฟต์แวร์ (ชื่อเลือกจากหมวด SOFTWARE ไม่มียี่ห้อ/รุ่น/สี/รูป)
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  UNIQUE KEY uq_category_value (category, value)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ค่าเริ่มต้น: ประเภทอุปกรณ์
INSERT IGNORE INTO setting_options (category, value, has_specs, is_software) VALUES
  ('DEVICE_TYPE', 'Notebook',       TRUE,  FALSE),
  ('DEVICE_TYPE', 'Notebook Owner', TRUE,  FALSE),
  ('DEVICE_TYPE', 'Computer PC',    TRUE,  FALSE),
  ('DEVICE_TYPE', 'Computer Set',   TRUE,  FALSE),
  ('DEVICE_TYPE', 'Monitor',        FALSE, FALSE),
  ('DEVICE_TYPE', 'Mobile',         FALSE, FALSE),
  ('DEVICE_TYPE', 'Tablet',         FALSE, FALSE),
  ('DEVICE_TYPE', 'Router',         FALSE, FALSE),
  ('DEVICE_TYPE', 'Conference',     FALSE, FALSE),
  ('DEVICE_TYPE', 'Drone',          FALSE, FALSE),
  ('DEVICE_TYPE', 'Software',       FALSE, TRUE);

-- ค่าเริ่มต้น: แผนก (IT = แผนกที่จัดการระบบได้ ห้ามลบ)
INSERT IGNORE INTO setting_options (category, value) VALUES
  ('DEPARTMENT', 'IT'),
  ('DEPARTMENT', 'HR'),
  ('DEPARTMENT', 'Accounting'),
  ('DEPARTMENT', 'Marketing'),
  ('DEPARTMENT', 'Sales'),
  ('DEPARTMENT', 'Engineering');


-- =============================================================================
-- 2. พนักงานและการเข้าสู่ระบบ (LINE Login)
-- =============================================================================

-- พนักงาน · ผูกบัญชี LINE ตอนเข้าใช้ครั้งแรกด้วยรหัสพนักงาน + เบอร์โทร
CREATE TABLE IF NOT EXISTS employees (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_code     VARCHAR(20)  NOT NULL UNIQUE,
  first_name        VARCHAR(100) NOT NULL,
  last_name         VARCHAR(100) NOT NULL,
  department        VARCHAR(100) NULL,                   -- ค่าจาก setting_options (DEPARTMENT)
  location          VARCHAR(100) NULL,                   -- ค่าจาก setting_options (LOCATION)
  email             VARCHAR(255) NULL,
  phone             VARCHAR(512) NULL,                   -- [เข้ารหัส]
  status            ENUM('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',

  -- บัญชี LINE ที่ใช้ log in
  line_user_id      VARCHAR(64)  NULL UNIQUE,            -- LINE user ID (sub จาก id_token)
  line_display_name VARCHAR(255) NULL,
  line_picture_url  VARCHAR(500) NULL,
  line_linked_at    DATETIME     NULL,

  created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- session ที่ log in อยู่ (เก็บ hash ของ token ไม่เก็บ token จริง)
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  CHAR(64)     PRIMARY KEY,                  -- SHA-256 ของ token
  employee_id INT UNSIGNED NOT NULL,
  expires_at  DATETIME     NOT NULL,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  KEY idx_sessions_employee (employee_id),
  KEY idx_sessions_expires (expires_at),
  CONSTRAINT fk_session_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- LINE ยืนยันตัวแล้วแต่ยังไม่ได้ผูกกับพนักงาน (รอกรอกรหัส + เบอร์โทร หมดอายุใน 15 นาที)
CREATE TABLE IF NOT EXISTS line_link_requests (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token_hash   CHAR(64)     NOT NULL UNIQUE,
  line_user_id VARCHAR(64)  NOT NULL,
  display_name VARCHAR(255) NULL,
  picture_url  VARCHAR(500) NULL,
  attempts     TINYINT UNSIGNED NOT NULL DEFAULT 0,      -- ไม่ใช้แล้ว (นับที่ line_link_attempts)
  expires_at   DATETIME     NOT NULL,
  created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- จำนวนครั้งที่กรอกผิดตอนผูก LINE นับต่อบัญชี LINE (เข้าสู่ระบบใหม่ไม่เริ่มนับใหม่)
CREATE TABLE IF NOT EXISTS line_link_attempts (
  line_user_id VARCHAR(64)  PRIMARY KEY,
  attempts     TINYINT UNSIGNED NOT NULL,
  last_at      DATETIME     NOT NULL                     -- ครั้งล่าสุดที่นับ (ครบแล้วไม่ขยับ = เริ่มนับเวลาพัก)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- 3. อุปกรณ์
-- =============================================================================

-- อุปกรณ์ในคลัง · สถานะ "ถูกยืม/ใช้งาน" ดูจาก device_assignments ที่ยังไม่คืน
CREATE TABLE IF NOT EXISTS devices (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  asset_code      VARCHAR(30)  NULL UNIQUE,              -- รหัสทรัพย์สินบนสติกเกอร์ QR (apps/api/src/lib/asset-code.ts)
  device_name     VARCHAR(100) NULL,
  device_type     VARCHAR(100) NOT NULL,                 -- ค่าจาก setting_options (DEVICE_TYPE)
  brand           VARCHAR(100) NULL,
  model           VARCHAR(100) NULL,
  serial_number   VARCHAR(100) NULL UNIQUE,
  teamview_id     VARCHAR(512) NULL,                     -- [เข้ารหัส]
  color           VARCHAR(50)  NULL,

  -- สเปค (แสดงเมื่อประเภทอุปกรณ์ has_specs = TRUE)
  cpu             VARCHAR(100) NULL,
  vga             VARCHAR(100) NULL,
  ram             VARCHAR(100) NULL,
  hdd             VARCHAR(100) NULL,
  monitor         VARCHAR(100) NULL,

  purchase_date   DATE         NULL,
  warranty_expiry DATE         NULL,
  status          ENUM('AVAILABLE','REPAIR','RETIRED') NOT NULL DEFAULT 'AVAILABLE',
  notes           MEDIUMTEXT   NULL,                     -- [เข้ารหัส]
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- รูปอุปกรณ์ 1 แถว = 1 ช่องรูป
CREATE TABLE IF NOT EXISTS device_pictures (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id  INT UNSIGNED NOT NULL,
  slot_key   VARCHAR(50)  NOT NULL,                      -- ช่องรูป เช่น 'front', 'back', 'serial', 'extra1', 'extra2'
  file_path  VARCHAR(255) NOT NULL,                      -- URL path เช่น '/uploads/devices/1734250000-front.jpg'
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  UNIQUE KEY uq_device_slot (device_id, slot_key),
  CONSTRAINT fk_pic_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- 4. การจับคู่และการยืม
-- =============================================================================

-- การจับคู่อุปกรณ์กับพนักงาน (เบิก / ยืม) · returned_at = NULL คือยังถืออยู่
CREATE TABLE IF NOT EXISTS device_assignments (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id        INT UNSIGNED NOT NULL,
  -- ผู้ถือ: พนักงาน (employee_id) หรือไซต์งาน (site_location) อย่างใดอย่างหนึ่ง
  employee_id      INT UNSIGNED NULL,
  site_location    VARCHAR(100) NULL,                    -- ไซต์งาน (ค่าจาก setting_options LOCATION) ไม่มีคนเซ็นรับ
  site_spot        VARCHAR(100) NULL,                    -- จุดติดตั้งที่ไซต์ เช่น ตู้ไฟชั้น 2
  site_requester   VARCHAR(100) NULL,                    -- คนที่ไซต์ที่ร้องขอ (ข้อความอ้างอิง ไม่ต้องเป็นพนักงาน)
  assigned_at      DATE         NOT NULL,
  returned_at      DATE         NULL,
  return_condition ENUM('GOOD','DAMAGED','LOST') NULL,   -- สภาพตอนรับคืนจากไซต์
  returned_by      INT UNSIGNED NULL,                    -- IT ที่รับคืนจากไซต์ [ไม่ทำ FK]
  returned_by_name VARCHAR(201) NULL,
  note             VARCHAR(255) NULL,
  request_id       INT UNSIGNED NULL,                    -- ใบขอที่ทำให้เกิดการจับคู่ [ไม่ทำ FK]
  due_date         DATE         NULL,                    -- กำหนดคืน (เฉพาะการยืม)

  -- device_id เฉพาะแถวที่ยังไม่คืน (คืนแล้ว = NULL) ใช้บังคับ 1 อุปกรณ์ถือได้ทีละ 1 คน
  active_device_id INT UNSIGNED
    GENERATED ALWAYS AS (IF(returned_at IS NULL, device_id, NULL)) STORED,

  UNIQUE KEY uq_one_active_per_device (active_device_id),
  KEY idx_employee (employee_id),
  KEY idx_site_location (site_location),
  CONSTRAINT fk_assign_device   FOREIGN KEY (device_id)   REFERENCES devices(id),
  CONSTRAINT fk_assign_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ประวัติการเปลี่ยนกำหนดคืน (IT เลื่อนวันคืนเอง หรืออนุมัติคำขอขยายเวลา ต้องมีเหตุผล)
CREATE TABLE IF NOT EXISTS assignment_due_changes (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  assignment_id   INT UNSIGNED NOT NULL,
  old_due         DATE         NOT NULL,
  new_due         DATE         NOT NULL,
  reason          VARCHAR(255) NOT NULL,
  changed_by      INT UNSIGNED NULL,                     -- IT ที่เปลี่ยน [ไม่ทำ FK]
  changed_by_name VARCHAR(201) NULL,
  changed_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  KEY idx_due_changes_assignment (assignment_id, id),
  CONSTRAINT fk_due_change_assignment FOREIGN KEY (assignment_id) REFERENCES device_assignments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- พนักงานขอขยายเวลายืม · IT อนุมัติแล้วเปลี่ยน due_date และบันทึกใน assignment_due_changes
CREATE TABLE IF NOT EXISTS due_extension_requests (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  assignment_id    INT UNSIGNED NOT NULL,
  employee_id      INT UNSIGNED NOT NULL,                -- ผู้ขอ
  old_due          DATE         NOT NULL,
  new_due          DATE         NOT NULL,
  reason           VARCHAR(255) NOT NULL,
  status           ENUM('PENDING','APPROVED','REJECTED','CANCELLED') NOT NULL DEFAULT 'PENDING',
  reviewed_by      INT UNSIGNED NULL,                    -- IT ที่ตรวจ [ไม่ทำ FK]
  reviewed_by_name VARCHAR(201) NULL,
  reviewed_at      DATETIME     NULL,
  review_note      VARCHAR(255) NULL,                    -- เหตุผล (บังคับตอนไม่อนุมัติ)
  created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  KEY idx_extension_assignment (assignment_id, status),
  KEY idx_extension_status (status, id),
  CONSTRAINT fk_extension_assignment FOREIGN KEY (assignment_id) REFERENCES device_assignments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- 5. ใบขออุปกรณ์
-- =============================================================================

-- ใบขอที่พนักงานส่งจากหน้า "ขอเบิกอุปกรณ์" (หรือ IT ออกแทน)
--   ประเภท : WITHDRAW เบิก · UPGRADE อัพเกรด · BORROW ยืม · RETURN คืน · TRANSFER โอนย้าย · REPAIR แจ้งซ่อม
--   ขั้นตอน : ส่งใบ -> IT ออกใบ (issued_*) -> ผู้ขอเซ็นและอัปโหลด (signed_*) -> IT ตรวจ (reviewed_*)
--            แจ้งซ่อมไม่มีเอกสาร: ส่งใบ -> IT รับเรื่อง (repair_accepted_*) -> IT ปิดงาน (reviewed_*)
--   ข้อมูลผู้ขอเก็บค่า ณ วันที่ขอไว้ในใบ เอกสารที่พิมพ์ซ้ำภายหลังจึงไม่เปลี่ยนตามโปรไฟล์
CREATE TABLE IF NOT EXISTS device_requests (
  id                      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_no              VARCHAR(30)  NOT NULL UNIQUE,  -- REQ-YYYYMMDD-XXXXXX

  -- ผู้ขอ (ค่า ณ วันที่ขอ)
  employee_id             INT UNSIGNED NOT NULL,
  requester_name          VARCHAR(201) NOT NULL,
  employee_code           VARCHAR(20)  NOT NULL,
  department              VARCHAR(100) NULL,
  position                VARCHAR(100) NULL,             -- ตำแหน่ง (ผู้ขอกรอกเองในใบ)
  location                VARCHAR(100) NULL,
  phone                   VARCHAR(512) NULL,             -- [เข้ารหัส]
  email                   VARCHAR(255) NULL,

  -- รายละเอียดคำขอ
  request_type            ENUM('WITHDRAW','UPGRADE','BORROW','RETURN','TRANSFER','REPAIR') NOT NULL DEFAULT 'WITHDRAW',
  device_type             VARCHAR(100) NOT NULL,         -- อัพเกรด/คืน/ซ่อม = ประเภทของอุปกรณ์ที่เลือก

  -- อุปกรณ์ที่ผู้ขอถืออยู่ (อัพเกรด / คืน / ซ่อม)
  upgrade_device_id       INT UNSIGNED NULL,             -- devices.id [ไม่ทำ FK]
  upgrade_device_name     VARCHAR(150) NULL,             -- อุปกรณ์ที่ไม่มีในรายชื่อ: ชื่อที่ผู้ขอกรอกเอง
  upgrade_device_serial   VARCHAR(100) NULL,             -- อุปกรณ์ที่ไม่มีในรายชื่อ: S/N ที่ผู้ขอกรอกเอง
  return_assignment_id    INT UNSIGNED NULL,             -- คืน: device_assignments.id ที่ถืออยู่ตอนส่งใบ

  -- โอนย้าย: ผู้รับโอน (ค่า ณ วันที่ขอ) · เครื่องที่โอนอยู่ใน device_request_items (item_no 1..N)
  transfer_to_id          INT UNSIGNED NULL,             -- employees.id [ไม่ทำ FK]
  transfer_to_name        VARCHAR(201) NULL,
  transfer_to_code        VARCHAR(20)  NULL,
  transfer_to_department  VARCHAR(100) NULL,

  quantity                SMALLINT UNSIGNED NULL,       -- เบิก/ยืม/โอนย้ายได้หลายเครื่อง (ไม่จำกัด) · ประเภทอื่น = 1
  needed_date             DATE         NULL,
  return_due              DATE         NULL,             -- ยืม = กำหนดคืน · คืน = วันที่จะนำมาคืน
  details                 TEXT         NULL,             -- ซ่อม = อาการ (บังคับ)
  programs                TEXT         NULL,

  -- สถานะ
  status                  ENUM('PENDING','APPROVED','REJECTED','CANCELLED') NOT NULL DEFAULT 'PENDING',
  cancelled_at            DATETIME     NULL,             -- ผู้ขอกดยกเลิกเมื่อ (ใบยังเก็บไว้)

  -- ใบขอที่เซ็นแล้ว (ไฟล์ใน uploads/requests)
  signed_file             VARCHAR(255) NULL,
  signed_mime             VARCHAR(50)  NULL,
  signed_uploaded_at      DATETIME     NULL,

  -- IT ตรวจใบ (อนุมัติ / ไม่อนุมัติ / ยกเลิก) [ไม่ทำ FK]
  reviewed_by             INT UNSIGNED NULL,
  reviewed_by_name        VARCHAR(201) NULL,
  reviewed_at             DATETIME     NULL,
  review_note             VARCHAR(255) NULL,             -- เหตุผล (บังคับตอนไม่อนุมัติ) · ซ่อม = ผลการซ่อม

  -- IT ปิดใบเก่าที่เอกสารไม่ครบ (ยกเว้นเอกสาร ต้องมีเหตุผล) NULL = ไม่ได้ยกเว้น
  docs_waived_by          INT UNSIGNED NULL,
  docs_waived_by_name     VARCHAR(201) NULL,
  docs_waived_at          DATETIME     NULL,
  docs_waived_note        VARCHAR(255) NULL,

  -- IT ขอให้อัปโหลดใบที่เซ็นใหม่ (ไฟล์เดิมถูกลบ) เก็บครั้งล่าสุด
  reupload_note           VARCHAR(255) NULL,
  reupload_by_name        VARCHAR(201) NULL,
  reupload_at             DATETIME     NULL,

  -- แจ้งซ่อม: IT รับเรื่องแล้ว (NULL = ยังไม่รับ)
  repair_accepted_at      DATETIME     NULL,
  repair_accepted_by_name VARCHAR(201) NULL,

  -- ใบที่ IT ออกแทนพนักงาน (ลาออก / log in ไม่ได้) IT อัปโหลดใบที่เซ็นแทนได้
  on_behalf_by            INT UNSIGNED NULL,
  on_behalf_by_name       VARCHAR(201) NULL,

  -- IT ออกใบ (กรอกส่วนรับมอบของใบ) ก่อนผู้ขอพิมพ์ไปเซ็น
  issued_by               INT UNSIGNED NULL,
  issued_by_name          VARCHAR(201) NULL,
  issued_at               DATETIME     NULL,             -- NULL = ยังไม่ออกใบ (ใบที่อนุมัติก่อนมีขั้นตอนนี้ใช้ใบรับแบบเดิม)

  -- ส่วนรับมอบ: IT กรอกตอนออกใบ (เบิก = รายละเอียดอุปกรณ์ · อัพเกรด = รายการอัพเกรด · คืน = ที่ได้รับคืน)
  -- ขอหลายเครื่อง: ช่อง receipt_* = เครื่องแรก · เครื่องที่ 2 เป็นต้นไปอยู่ใน device_request_items
  receipt_device_id       INT UNSIGNED NULL,             -- อุปกรณ์ในคลังที่เลือก [ไม่ทำ FK]
  receipt_device_name     VARCHAR(150) NULL,
  receipt_brand           VARCHAR(100) NULL,
  receipt_model           VARCHAR(100) NULL,
  receipt_serial          VARCHAR(100) NULL,
  receipt_code            VARCHAR(100) NULL,
  receipt_spec            VARCHAR(255) NULL,
  receipt_accessories     SET('ADAPTER','MOUSE','KEYBOARD','BAG') NULL,
                                                         -- อุปกรณ์เสริมที่ส่งมอบ (ใบคืน = ที่ได้รับคืน)
  receipt_result          ENUM('COMPLETE','INCOMPLETE','PROBLEM') NULL,
                                                         -- ผลการรับคืน: ครบถ้วน / ไม่ครบ / พบปัญหา
  receipt_upgrade_items   TEXT         NULL,

  -- ใบรับที่เซ็นแล้ว (ไฟล์ใน uploads/requests)
  receipt_file            VARCHAR(255) NULL,
  receipt_mime            VARCHAR(50)  NULL,
  receipt_uploaded_at     DATETIME     NULL,

  created_at              TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  KEY idx_requests_employee (employee_id),
  CONSTRAINT fk_request_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ใบเบิก/ยืมที่ขอหลายเครื่อง: เครื่องที่ 2 เป็นต้นไปที่ IT เลือกจากคลังตอนออกใบ
-- เก็บข้อมูลเครื่อง ณ ตอนออกใบไว้พิมพ์ในส่วนรับมอบ · จับคู่ทีละเครื่องที่หน้าจับคู่อุปกรณ์ (อ้างใบเดียวกัน)
-- ใบโอนย้าย: ทุกเครื่องที่โอน (เริ่มที่ 1) เก็บตอนส่งใบ · อนุมัติแล้วระบบโอนการถือครองให้ทันที
CREATE TABLE IF NOT EXISTS device_request_items (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_id  INT UNSIGNED NOT NULL,
  item_no     SMALLINT UNSIGNED NOT NULL,                -- ลำดับเครื่องในใบ (เบิก/ยืม เริ่มที่ 2 · เครื่องที่ 1 = receipt_* · โอนย้าย เริ่มที่ 1)
  device_id   INT UNSIGNED NOT NULL,                     -- devices.id [ไม่ทำ FK]
  device_name VARCHAR(150) NULL,
  brand       VARCHAR(100) NULL,
  model       VARCHAR(100) NULL,
  serial      VARCHAR(100) NULL,
  code        VARCHAR(100) NULL,                         -- Asset Code
  spec        VARCHAR(255) NULL,                         -- สเปคย่อ (CPU, การ์ดจอ, RAM, ดิสก์)
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  UNIQUE KEY uq_request_item (request_id, item_no),
  KEY idx_request_items_device (device_id),
  CONSTRAINT fk_request_item_request FOREIGN KEY (request_id) REFERENCES device_requests(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ประวัติการเปลี่ยนสเปคอุปกรณ์จากการอนุมัติใบขออัพเกรด (1 แถว = 1 ช่องที่เปลี่ยน)
CREATE TABLE IF NOT EXISTS device_upgrades (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id        INT UNSIGNED NOT NULL,
  request_id       INT UNSIGNED NULL,                    -- ใบขออัพเกรดที่ทำให้เปลี่ยน
  field            ENUM('cpu','vga','ram','hdd','monitor') NOT NULL,
  old_value        VARCHAR(100) NULL,
  new_value        VARCHAR(100) NULL,
  upgraded_by      INT UNSIGNED NULL,                    -- IT ที่อนุมัติ [ไม่ทำ FK]
  upgraded_by_name VARCHAR(201) NULL,
  upgraded_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  KEY idx_upgrades_device (device_id, upgraded_at),
  CONSTRAINT fk_upgrade_device  FOREIGN KEY (device_id)  REFERENCES devices(id)         ON DELETE CASCADE,
  CONSTRAINT fk_upgrade_request FOREIGN KEY (request_id) REFERENCES device_requests(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- 6. แจ้งเตือนในเว็บ (กระดิ่งมุมขวาบน)
-- =============================================================================

-- 1 แถว = 1 ผู้รับ · dedupe_key กันแจ้งซ้ำ (เช่น เตือนใกล้ครบกำหนดคืน)
CREATE TABLE IF NOT EXISTS notifications (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_id INT UNSIGNED NOT NULL,                     -- ผู้รับ
  kind        VARCHAR(30)  NOT NULL,                     -- เช่น REQUEST_NEW, REPAIR_NEW, DUE_SOON, OVERDUE
  title       VARCHAR(200) NOT NULL,
  body        VARCHAR(255) NULL,
  link        VARCHAR(255) NULL,                         -- path ในเว็บที่กดแล้วไป
  dedupe_key  VARCHAR(100) NULL,
  read_at     DATETIME     NULL,                         -- NULL = ยังไม่อ่าน
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  UNIQUE KEY uq_notification_dedupe (employee_id, dedupe_key),
  KEY idx_notifications_employee (employee_id, id),
  CONSTRAINT fk_notification_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- 7. log การใช้งาน
-- =============================================================================

-- ใคร log in / log out เมื่อไร และเพิ่ม / แก้ไข / ลบ / เปิดดูเอกสารอะไร
-- API เป็นคนเขียน (apps/api/src/lib/activity.ts) การเปิดดูข้อมูลทั่วไป (GET) ไม่เก็บ
CREATE TABLE IF NOT EXISTS activity_logs (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

  -- ผู้ใช้ (รหัส/ชื่อ ณ ตอนนั้น) [ไม่ทำ FK]
  employee_id   INT UNSIGNED NULL,
  employee_code VARCHAR(20)  NULL,
  employee_name VARCHAR(201) NULL,

  action        ENUM('LOGIN','LOGOUT','CREATE','UPDATE','DELETE','VIEW') NOT NULL,
  description   VARCHAR(255) NOT NULL,                   -- เช่น 'แก้ไขอุปกรณ์ #12', 'อนุมัติใบขอเบิก #3'
  method        VARCHAR(10)  NULL,
  path          VARCHAR(255) NULL,
  status_code   SMALLINT UNSIGNED NULL,                  -- 4xx/5xx = ทำไม่สำเร็จ (เช่น 403 ไม่มีสิทธิ์)
  ip            VARCHAR(45)  NULL,
  user_agent    VARCHAR(255) NULL,                       -- browser / อุปกรณ์ที่ใช้
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  KEY idx_activity_employee (employee_id, created_at),
  KEY idx_activity_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- เลขรหัสทรัพย์สินล่าสุดที่เคยออกของแต่ละตัวย่อ (เช่น NB → 12)
-- ลบเครื่องเลขล่าสุดไปแล้ว เครื่องใหม่ต้องไม่ได้เลขเดิม (สติกเกอร์ QR เก่าจะชี้ผิดเครื่อง)
CREATE TABLE IF NOT EXISTS asset_code_counters (
  prefix   VARCHAR(10)  NOT NULL PRIMARY KEY,
  last_no  INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
