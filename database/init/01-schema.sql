CREATE TABLE employees (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_code VARCHAR(20)  NOT NULL UNIQUE,
  first_name    VARCHAR(100) NOT NULL,
  last_name     VARCHAR(100) NOT NULL,
  department    VARCHAR(100) NULL,
  location      VARCHAR(100) NULL,
  email         VARCHAR(255) NULL,
  phone         VARCHAR(20)  NULL,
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

CREATE TABLE devices (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_name     VARCHAR(100) NULL,
  device_type     VARCHAR(100) NOT NULL, -- ค่าที่ใช้ได้กำหนดในหน้า Setting (ตาราง setting_options)
  brand           VARCHAR(100) NULL,
  model           VARCHAR(100) NULL,
  serial_number   VARCHAR(100) NULL UNIQUE,
  teamview_id     VARCHAR(50)  NULL,
  color           VARCHAR(50)  NULL,
  cpu             VARCHAR(100) NULL,
  vga             VARCHAR(100) NULL,
  ram             VARCHAR(100) NULL,
  hdd             VARCHAR(100) NULL,
  monitor         VARCHAR(100) NULL,
  picture         VARCHAR(255) NULL,
  purchase_date   DATE NULL,
  warranty_expiry DATE NULL,
  status          ENUM('AVAILABLE','REPAIR','RETIRED') NOT NULL DEFAULT 'AVAILABLE',
  notes           TEXT NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE device_assignments (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id   INT UNSIGNED NOT NULL,
  employee_id INT UNSIGNED NOT NULL,
  assigned_at DATE NOT NULL,
  returned_at DATE NULL,
  note        VARCHAR(255) NULL,
  -- ค่าเป็น device_id เฉพาะแถวที่ยังไม่คืน (NULL = คืนแล้ว)
  active_device_id INT UNSIGNED
    GENERATED ALWAYS AS (IF(returned_at IS NULL, device_id, NULL)) STORED,
  UNIQUE KEY uq_one_active_per_device (active_device_id),
  KEY idx_employee (employee_id),
  CONSTRAINT fk_assign_device   FOREIGN KEY (device_id)   REFERENCES devices(id),
  CONSTRAINT fk_assign_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
);