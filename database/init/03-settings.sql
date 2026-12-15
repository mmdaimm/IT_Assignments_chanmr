SET NAMES utf8mb4;

-- ตัวเลือกของ dropdown ที่แก้ได้จากหน้า Setting
-- ไฟล์นี้รันซ้ำได้ ใช้ทั้งกับ DB ใหม่ (Docker รันให้อัตโนมัติ) และ DB เดิมที่มีข้อมูลอยู่แล้ว (รันเอง)

-- DB เดิมยังเป็น ENUM อยู่ ต้องเปลี่ยนเป็น VARCHAR เพื่อเพิ่มหรือแก้ไขประเภทได้
ALTER TABLE devices MODIFY device_type VARCHAR(100) NOT NULL;
ALTER TABLE devices MODIFY ram VARCHAR(100) NULL;

CREATE TABLE IF NOT EXISTS setting_options (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category   ENUM('DEVICE_TYPE','DEPARTMENT','LOCATION','CPU','RAM','HDD','VGA','MONITOR') NOT NULL,
  value      VARCHAR(100) NOT NULL,
  -- ใช้เฉพาะ DEVICE_TYPE: TRUE = ฟอร์มอุปกรณ์แสดงช่องสเปคคอม (CPU/RAM/VGA/HDD/TeamViewer)
  has_specs  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_category_value (category, value)
);

-- ค่าเริ่มต้น
INSERT IGNORE INTO setting_options (category, value, has_specs) VALUES
  ('DEVICE_TYPE', 'LAPTOP',      TRUE),
  ('DEVICE_TYPE', 'DESKTOP',     TRUE),
  ('DEVICE_TYPE', 'DESKTOP SET', TRUE),
  ('DEVICE_TYPE', 'MONITOR',     FALSE),
  ('DEVICE_TYPE', 'PRINTER',     FALSE),
  ('DEVICE_TYPE', 'NETWORK',     FALSE),
  ('DEVICE_TYPE', 'PHONE',       FALSE),
  ('DEPARTMENT',  'IT',          FALSE),
  ('DEPARTMENT',  'HR',          FALSE),
  ('DEPARTMENT',  'Accounting',  FALSE),
  ('DEPARTMENT',  'Marketing',   FALSE),
  ('DEPARTMENT',  'Sales',       FALSE),
  ('DEPARTMENT',  'Engineering', FALSE);

-- ดึงทุกค่าที่มีอยู่ในข้อมูลจริงมาเป็นตัวเลือก
-- dropdown จะได้มีค่าเดิมครบ และแก้ชื่อหรือลบจากหน้า Setting ได้
INSERT IGNORE INTO setting_options (category, value)
  SELECT DISTINCT 'DEVICE_TYPE', device_type FROM devices WHERE device_type <> ''
  UNION SELECT DISTINCT 'DEPARTMENT', department FROM employees WHERE department <> ''
  UNION SELECT DISTINCT 'LOCATION',   location   FROM employees WHERE location   <> ''
  UNION SELECT DISTINCT 'CPU',        cpu        FROM devices   WHERE cpu        <> ''
  UNION SELECT DISTINCT 'RAM',        ram        FROM devices   WHERE ram        <> ''
  UNION SELECT DISTINCT 'HDD',        hdd        FROM devices   WHERE hdd        <> ''
  UNION SELECT DISTINCT 'VGA',        vga        FROM devices   WHERE vga        <> ''
  UNION SELECT DISTINCT 'MONITOR',    monitor    FROM devices   WHERE monitor    <> '';
