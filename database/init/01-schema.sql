-- โครงสร้างฐานข้อมูลทั้งหมดของระบบ (รวมจาก 01 และ 03-06 เดิม)
-- Docker รันไฟล์นี้ให้อัตโนมัติตอนสร้าง DB ครั้งแรก (volume ว่าง)
-- ข้อมูลตัวอย่างอยู่แยกที่ database/seed/02-seed.sql ใช้เฉพาะ dev (docker-compose.yml) ห้ามใช้กับ production
-- ติดตั้งเองโดยไม่ใช้ Docker (เช่น Plesk/phpMyAdmin): import ไฟล์นี้ไฟล์เดียว
-- ทุกตารางเป็น CREATE TABLE IF NOT EXISTS จึงรันซ้ำได้โดยไม่กระทบข้อมูลเดิม
-- API ตรวจและเพิ่มตาราง/คอลัมน์ที่ขาดให้เองตอนเริ่มทำงาน (it_support_api/src/migrate.ts) แก้โครงสร้างต้องแก้ทั้งสองที่

SET NAMES utf8mb4;

-- ======================================================================
-- พนักงาน อุปกรณ์ และการจับคู่อุปกรณ์
-- ======================================================================
CREATE TABLE IF NOT EXISTS employees (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_code VARCHAR(20)  NOT NULL UNIQUE,
  first_name    VARCHAR(100) NOT NULL,
  last_name     VARCHAR(100) NOT NULL,
  department    VARCHAR(100) NULL,
  location      VARCHAR(100) NULL,
  email         VARCHAR(255) NULL,
  phone         VARCHAR(512) NULL, -- เข้ารหัส (apps/api/src/lib/crypto.ts)
  status        ENUM('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  -- บัญชี LINE ที่ใช้ log in (ผูกตอนเข้าใช้ครั้งแรกด้วยรหัสพนักงาน + เบอร์โทร)
  -- API เพิ่มคอลัมน์เหล่านี้ให้เองใน DB เดิม (it_support_api/src/migrate.ts) แก้โครงสร้างต้องแก้ทั้งสองที่
  line_user_id      VARCHAR(64)  NULL UNIQUE,  -- LINE user ID (sub จาก id_token) ใช้เช็กตอน log in
  line_display_name VARCHAR(255) NULL,
  line_picture_url  VARCHAR(500) NULL,
  line_linked_at    DATETIME     NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS devices (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  asset_code      VARCHAR(30)  NULL UNIQUE, -- รหัสทรัพย์สินบนสติกเกอร์ QR (apps/api/src/lib/asset-code.ts)
  device_name     VARCHAR(100) NULL,
  device_type     VARCHAR(100) NOT NULL, -- ค่าที่ใช้ได้กำหนดในหน้า Setting (ตาราง setting_options)
  brand           VARCHAR(100) NULL,
  model           VARCHAR(100) NULL,
  serial_number   VARCHAR(100) NULL UNIQUE,
  teamview_id     VARCHAR(512) NULL, -- เข้ารหัส
  color           VARCHAR(50)  NULL,
  cpu             VARCHAR(100) NULL,
  vga             VARCHAR(100) NULL,
  ram             VARCHAR(100) NULL,
  hdd             VARCHAR(100) NULL,
  monitor         VARCHAR(100) NULL,
  purchase_date   DATE NULL,
  warranty_expiry DATE NULL,
  status          ENUM('AVAILABLE','REPAIR','RETIRED') NOT NULL DEFAULT 'AVAILABLE',
  notes           MEDIUMTEXT NULL, -- เข้ารหัส
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS device_assignments (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id   INT UNSIGNED NOT NULL,
  employee_id INT UNSIGNED NOT NULL,
  assigned_at DATE NOT NULL,
  returned_at DATE NULL,
  note        VARCHAR(255) NULL,
  request_id  INT UNSIGNED NULL,                         -- จับคู่จากใบขอใบไหน (อ้างอิงเท่านั้น ไม่ทำ FK)
  due_date    DATE NULL,                                 -- กำหนดคืน (เฉพาะการยืม)
  -- ค่าเป็น device_id เฉพาะแถวที่ยังไม่คืน (NULL = คืนแล้ว)
  active_device_id INT UNSIGNED
    GENERATED ALWAYS AS (IF(returned_at IS NULL, device_id, NULL)) STORED,
  UNIQUE KEY uq_one_active_per_device (active_device_id),
  KEY idx_employee (employee_id),
  CONSTRAINT fk_assign_device   FOREIGN KEY (device_id)   REFERENCES devices(id),
  CONSTRAINT fk_assign_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
);

-- ======================================================================
-- ตัวเลือก dropdown (หน้า Setting)
-- ======================================================================
-- ตัวเลือกของ dropdown ที่แก้ได้จากหน้า Setting
CREATE TABLE IF NOT EXISTS setting_options (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category   ENUM('DEVICE_TYPE','DEPARTMENT','LOCATION','CPU','RAM','HDD','VGA','MONITOR','SOFTWARE') NOT NULL,  -- SOFTWARE = รายชื่อโปรแกรม
  value      VARCHAR(100) NOT NULL,
  -- ใช้เฉพาะ DEVICE_TYPE: TRUE = ฟอร์มอุปกรณ์แสดงช่องสเปคคอม (CPU/RAM/VGA/HDD/TeamViewer)
  has_specs  BOOLEAN NOT NULL DEFAULT FALSE,
  -- ใช้เฉพาะ DEVICE_TYPE: TRUE = ซอฟต์แวร์ (ชื่อเลือกจากหมวด SOFTWARE, ไม่มียี่ห้อ/รุ่น/สี/รูป)
  is_software BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_category_value (category, value)
);

-- ค่าเริ่มต้น
INSERT IGNORE INTO setting_options (category, value, has_specs) VALUES
  ('DEVICE_TYPE', 'Notebook',       TRUE),
  ('DEVICE_TYPE', 'Notebook Owner', TRUE),
  ('DEVICE_TYPE', 'Computer PC',    TRUE),
  ('DEVICE_TYPE', 'Computer Set',   TRUE),
  ('DEVICE_TYPE', 'Monitor',        FALSE),
  ('DEVICE_TYPE', 'Mobile',         FALSE),
  ('DEVICE_TYPE', 'Tablet',         FALSE),
  ('DEVICE_TYPE', 'Router',         FALSE),
  ('DEVICE_TYPE', 'Conference',     FALSE),
  ('DEVICE_TYPE', 'Drone',          FALSE),
  ('DEPARTMENT',  'IT',          FALSE),
  ('DEPARTMENT',  'HR',          FALSE),
  ('DEPARTMENT',  'Accounting',  FALSE),
  ('DEPARTMENT',  'Marketing',   FALSE),
  ('DEPARTMENT',  'Sales',       FALSE),
  ('DEPARTMENT',  'Engineering', FALSE);

INSERT IGNORE INTO setting_options (category, value, has_specs, is_software) VALUES
  ('DEVICE_TYPE', 'Software', FALSE, TRUE);

-- ======================================================================
-- รูปอุปกรณ์
-- ======================================================================
CREATE TABLE IF NOT EXISTS device_pictures (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id  INT UNSIGNED NOT NULL,
  slot_key   VARCHAR(50) NOT NULL,   -- เก็บชื่อช่อง เช่น 'front', 'back', 'serial', 'extra1', 'extra2'
  file_path  VARCHAR(255) NOT NULL,  -- เก็บ URL Path เช่น '/uploads/devices/1734250000-front.jpg'
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_device_slot (device_id, slot_key),
  CONSTRAINT fk_pic_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
);

-- ======================================================================
-- ระบบ log in ด้วย LINE
-- ======================================================================
-- session ที่ log in อยู่ (เก็บ hash ของ token ไม่เก็บ token จริง)
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  CHAR(64) PRIMARY KEY,
  employee_id INT UNSIGNED NOT NULL,
  expires_at  DATETIME NOT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sessions_employee (employee_id),
  KEY idx_sessions_expires (expires_at),
  CONSTRAINT fk_session_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

-- LINE ยืนยันตัวแล้วแต่ยังไม่ได้ผูกกับพนักงาน (รอกรอกรหัส + เบอร์โทร หมดอายุใน 15 นาที)
CREATE TABLE IF NOT EXISTS line_link_requests (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token_hash   CHAR(64) NOT NULL UNIQUE,
  line_user_id VARCHAR(64) NOT NULL,
  display_name VARCHAR(255) NULL,
  picture_url  VARCHAR(500) NULL,
  attempts     TINYINT UNSIGNED NOT NULL DEFAULT 0, -- ไม่ใช้แล้ว (นับที่ line_link_attempts)
  expires_at   DATETIME NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- จำนวนครั้งที่กรอกผิดตอนผูก LINE นับต่อบัญชี LINE (เข้าสู่ระบบใหม่ไม่เริ่มนับใหม่)
CREATE TABLE IF NOT EXISTS line_link_attempts (
  line_user_id VARCHAR(64) PRIMARY KEY,
  attempts     TINYINT UNSIGNED NOT NULL,
  last_at      DATETIME NOT NULL                          -- ครั้งล่าสุดที่นับ (ครบแล้วไม่ขยับ = เริ่มนับเวลาพัก)
);

-- ======================================================================
-- ใบเบิก / อัพเกรดอุปกรณ์
-- ======================================================================
-- ใบเบิก/อัพเกรดคอมพิวเตอร์และอุปกรณ์ IT ที่พนักงานส่งจากหน้า "ขอเบิกอุปกรณ์"
-- ประเภท: เบิก อัพเกรด ยืม คืน โอนย้าย · quantity/needed_date ไม่บังคับ · return_due เฉพาะคำขอยืม
-- ข้อมูลผู้ขอ (ชื่อ แผนก ฯลฯ) เก็บค่า ณ วันที่ขอไว้ในใบ เอกสารที่พิมพ์ซ้ำภายหลังจึงไม่เปลี่ยนตามโปรไฟล์

CREATE TABLE IF NOT EXISTS device_requests (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_no     VARCHAR(30)  NOT NULL UNIQUE,          -- REQ-YYYYMMDD-XXXXXX
  employee_id    INT UNSIGNED NOT NULL,
  requester_name VARCHAR(201) NOT NULL,
  employee_code  VARCHAR(20)  NOT NULL,
  department     VARCHAR(100) NULL,
  position       VARCHAR(100) NULL,                      -- ตำแหน่ง (ผู้ขอกรอกเองในใบ)
  location       VARCHAR(100) NULL,
  phone          VARCHAR(512) NULL, -- เข้ารหัส
  email          VARCHAR(255) NULL,
  request_type   ENUM('WITHDRAW','UPGRADE','BORROW','RETURN','TRANSFER','REPAIR') NOT NULL DEFAULT 'WITHDRAW',
  device_type    VARCHAR(100) NOT NULL,                  -- ขออัพเกรด = ประเภทของอุปกรณ์ที่เลือก
  upgrade_device_id INT UNSIGNED NULL,                   -- ขออัพเกรด/ขอคืน: อุปกรณ์ที่ผู้ขอถืออยู่ (อ้างอิงเท่านั้น ไม่ทำ FK)
  upgrade_device_name   VARCHAR(150) NULL,               -- ขออัพเกรดอุปกรณ์ที่ไม่มีในรายชื่อ: ชื่อที่ผู้ขอกรอกเอง
  upgrade_device_serial VARCHAR(100) NULL,               -- ขออัพเกรดอุปกรณ์ที่ไม่มีในรายชื่อ: S/N ที่ผู้ขอกรอกเอง
  return_assignment_id  INT UNSIGNED NULL,               -- ขอคืน: การจับคู่ (device_assignments.id) ที่ผู้ขอถืออยู่ตอนส่งใบ
  quantity       SMALLINT UNSIGNED NULL,
  needed_date    DATE NULL,
  return_due     DATE NULL,                              -- กำหนดคืน (เฉพาะคำขอยืม)
  details        TEXT NULL,
  programs       TEXT NULL,
  status         ENUM('PENDING','APPROVED','REJECTED','CANCELLED') NOT NULL DEFAULT 'PENDING',
  cancelled_at   DATETIME NULL,                          -- ผู้ขอกดยกเลิกเมื่อ (ใบยังเก็บไว้)
  signed_file        VARCHAR(255) NULL,                  -- ใบที่เซ็นแล้ว (ชื่อไฟล์ใน uploads/requests)
  signed_mime        VARCHAR(50)  NULL,
  signed_uploaded_at DATETIME NULL,
  -- แผนก IT ตรวจใบ (อนุมัติ/ไม่อนุมัติ/ยกเลิก) ไม่ทำ FK ไว้ ลบพนักงาน IT ได้โดยประวัติยังอยู่
  reviewed_by        INT UNSIGNED NULL,
  reviewed_by_name   VARCHAR(201) NULL,
  reviewed_at        DATETIME NULL,
  review_note        VARCHAR(255) NULL,                  -- เหตุผล (บังคับตอนไม่อนุมัติ)
  -- IT ปิดใบเก่าที่เอกสารที่เซ็นไม่ครบ (ยกเว้นเอกสาร ต้องมีเหตุผล) NULL = ไม่ได้ยกเว้น
  docs_waived_by      INT UNSIGNED NULL,
  docs_waived_by_name VARCHAR(201) NULL,
  docs_waived_at      DATETIME NULL,
  docs_waived_note    VARCHAR(255) NULL,
  -- IT ขอให้ผู้ขออัปโหลดใบที่เซ็นใหม่ (ไฟล์เดิมถูกลบ) เก็บเหตุผลครั้งล่าสุด
  reupload_note       VARCHAR(255) NULL,
  reupload_by_name    VARCHAR(201) NULL,
  reupload_at         DATETIME NULL,
  -- แจ้งซ่อม: IT รับเรื่องแล้ว (NULL = ยังไม่รับ)
  repair_accepted_at      DATETIME NULL,
  repair_accepted_by_name VARCHAR(201) NULL,
  -- ใบคืนที่ IT ออกแทนพนักงาน (ลาออก / log in ไม่ได้) IT อัปโหลดใบที่เซ็นแทนได้
  on_behalf_by        INT UNSIGNED NULL,
  on_behalf_by_name   VARCHAR(201) NULL,
  -- IT ออกใบเบิก (ใส่รายละเอียดอุปกรณ์ลงส่วนรับมอบของใบ) ก่อนผู้ขอพิมพ์ไปเซ็น
  issued_by          INT UNSIGNED NULL,
  issued_by_name     VARCHAR(201) NULL,
  issued_at          DATETIME NULL,                      -- NULL = ยังไม่ออกใบ (ใบที่อนุมัติก่อนมีขั้นตอนนี้ใช้ใบรับแบบเดิม)
  -- รายละเอียดอุปกรณ์: IT กรอกตอนออกใบเบิก (เบิก = รายละเอียดอุปกรณ์, อัพเกรด = รายการอัพเกรด)
  receipt_device_id     INT UNSIGNED NULL,             -- อุปกรณ์ในคลังที่เลือก (อ้างอิงเท่านั้น ไม่ทำ FK)
  receipt_device_name   VARCHAR(150) NULL,
  receipt_brand         VARCHAR(100) NULL,
  receipt_model         VARCHAR(100) NULL,
  receipt_serial        VARCHAR(100) NULL,
  receipt_code          VARCHAR(100) NULL,
  receipt_spec          VARCHAR(255) NULL,
  receipt_accessories   SET('ADAPTER','MOUSE','KEYBOARD','BAG') NULL,  -- อุปกรณ์เสริมที่ส่งมอบพร้อมเครื่อง (ใบคืน = ที่ได้รับคืน)
  receipt_result        ENUM('COMPLETE','INCOMPLETE','PROBLEM') NULL,  -- ผลการรับมอบ: ครบถ้วน/ไม่ครบ/พบปัญหา (ใบคืน)
  receipt_upgrade_items TEXT NULL,
  receipt_file          VARCHAR(255) NULL,             -- ใบรับที่เซ็นแล้ว (uploads/requests)
  receipt_mime          VARCHAR(50)  NULL,
  receipt_uploaded_at   DATETIME NULL,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_requests_employee (employee_id),
  CONSTRAINT fk_request_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
);

-- ======================================================================
-- log การใช้งาน: ใคร log in/log out เมื่อไร และเพิ่ม/แก้ไข/ลบ/เปิดดูเอกสารอะไร
-- API เป็นคนเขียน (it_support_api/src/lib/activity.ts) ดูข้อมูลการใช้งานทั่วไป (GET) ไม่เก็บ
-- ======================================================================
-- ประวัติการเปลี่ยนกำหนดคืนของการยืม (IT เลื่อนวันคืนให้ ต้องมีเหตุผล)
CREATE TABLE IF NOT EXISTS assignment_due_changes (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  assignment_id   INT UNSIGNED NOT NULL,
  old_due         DATE NOT NULL,
  new_due         DATE NOT NULL,
  reason          VARCHAR(255) NOT NULL,
  changed_by      INT UNSIGNED NULL,                     -- IT ที่เปลี่ยน (ไม่ทำ FK ลบพนักงานได้โดยประวัติยังอยู่)
  changed_by_name VARCHAR(201) NULL,
  changed_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_due_changes_assignment (assignment_id, id),
  CONSTRAINT fk_due_change_assignment FOREIGN KEY (assignment_id) REFERENCES device_assignments(id) ON DELETE CASCADE
);

-- แจ้งเตือนในเว็บ (กระดิ่งมุมขวาบน) 1 แถว = 1 ผู้รับ · dedupe_key กันแจ้งซ้ำ (เช่น เตือนใกล้ครบกำหนดคืน)
CREATE TABLE IF NOT EXISTS notifications (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_id INT UNSIGNED NOT NULL,
  kind        VARCHAR(30)  NOT NULL,
  title       VARCHAR(200) NOT NULL,
  body        VARCHAR(255) NULL,
  link        VARCHAR(255) NULL,                     -- หน้าที่กดแล้วไป (path ในเว็บ)
  dedupe_key  VARCHAR(100) NULL,
  read_at     DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_notification_dedupe (employee_id, dedupe_key),
  KEY idx_notifications_employee (employee_id, id),
  CONSTRAINT fk_notification_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

-- พนักงานขอขยายเวลายืม (IT อนุมัติแล้วเปลี่ยนกำหนดคืนและเก็บใน assignment_due_changes)
CREATE TABLE IF NOT EXISTS due_extension_requests (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  assignment_id    INT UNSIGNED NOT NULL,
  employee_id      INT UNSIGNED NOT NULL,
  old_due          DATE NOT NULL,
  new_due          DATE NOT NULL,
  reason           VARCHAR(255) NOT NULL,
  status           ENUM('PENDING','APPROVED','REJECTED','CANCELLED') NOT NULL DEFAULT 'PENDING',
  reviewed_by      INT UNSIGNED NULL,                -- IT ที่ตรวจ (ไม่ทำ FK)
  reviewed_by_name VARCHAR(201) NULL,
  reviewed_at      DATETIME NULL,
  review_note      VARCHAR(255) NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_extension_assignment (assignment_id, status),
  KEY idx_extension_status (status, id),
  CONSTRAINT fk_extension_assignment FOREIGN KEY (assignment_id) REFERENCES device_assignments(id) ON DELETE CASCADE
);

-- ประวัติการเปลี่ยนสเปคอุปกรณ์จากการอนุมัติใบขออัพเกรด (1 แถว = 1 ช่องที่เปลี่ยน)
CREATE TABLE IF NOT EXISTS device_upgrades (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id        INT UNSIGNED NOT NULL,
  request_id       INT UNSIGNED NULL,                    -- ใบขออัพเกรดที่ทำให้เปลี่ยน
  field            ENUM('cpu','vga','ram','hdd','monitor') NOT NULL,
  old_value        VARCHAR(100) NULL,
  new_value        VARCHAR(100) NULL,
  upgraded_by      INT UNSIGNED NULL,
  upgraded_by_name VARCHAR(201) NULL,
  upgraded_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_upgrades_device (device_id, upgraded_at),
  CONSTRAINT fk_upgrade_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
  CONSTRAINT fk_upgrade_request FOREIGN KEY (request_id) REFERENCES device_requests(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  -- ผู้ใช้ (เก็บรหัส/ชื่อ ณ ตอนนั้นไว้ด้วย ไม่ทำ FK ลบพนักงานแล้วประวัติยังอยู่)
  employee_id   INT UNSIGNED NULL,
  employee_code VARCHAR(20)  NULL,
  employee_name VARCHAR(201) NULL,
  action        ENUM('LOGIN','LOGOUT','CREATE','UPDATE','DELETE','VIEW') NOT NULL,
  description   VARCHAR(255) NOT NULL,                 -- เช่น 'แก้ไขอุปกรณ์ #12', 'อนุมัติใบขอเบิก #3'
  method        VARCHAR(10)  NULL,
  path          VARCHAR(255) NULL,
  status_code   SMALLINT UNSIGNED NULL,                -- 4xx/5xx = ทำไม่สำเร็จ (เช่น 403 ไม่มีสิทธิ์)
  ip            VARCHAR(45)  NULL,
  user_agent    VARCHAR(255) NULL,                     -- browser/อุปกรณ์ที่ใช้
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_activity_employee (employee_id, created_at),
  KEY idx_activity_created (created_at)
);
