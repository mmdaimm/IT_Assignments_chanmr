-- ใบเบิก/อัพเกรดคอมพิวเตอร์และอุปกรณ์ IT ที่พนักงานส่งจากหน้า "ขอเบิกอุปกรณ์"
-- (BORROW/RETURN/TRANSFER, quantity, needed_date, return_due เป็นของใบรุ่นเก่า ฟอร์มปัจจุบันไม่ใช้แล้ว)
-- API สร้างตารางนี้ให้เองตอนเริ่มทำงานด้วย (it_support_api/src/migrate.ts) แก้โครงสร้างต้องแก้ทั้งสองที่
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
  phone          VARCHAR(20)  NULL,
  email          VARCHAR(255) NULL,
  request_type   ENUM('WITHDRAW','UPGRADE','BORROW','RETURN','TRANSFER') NOT NULL DEFAULT 'WITHDRAW',
  device_type    VARCHAR(100) NOT NULL,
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
  -- ใบรับ: IT กรอกตอนอนุมัติ (เบิก = รายละเอียดอุปกรณ์, อัพเกรด = รายการอัพเกรด)
  receipt_device_id     INT UNSIGNED NULL,             -- อุปกรณ์ในคลังที่เลือก (อ้างอิงเท่านั้น ไม่ทำ FK)
  receipt_device_name   VARCHAR(150) NULL,
  receipt_brand         VARCHAR(100) NULL,
  receipt_model         VARCHAR(100) NULL,
  receipt_serial        VARCHAR(100) NULL,
  receipt_code          VARCHAR(100) NULL,
  receipt_spec          VARCHAR(255) NULL,
  receipt_upgrade_items TEXT NULL,
  receipt_file          VARCHAR(255) NULL,             -- ใบรับที่เซ็นแล้ว (uploads/requests)
  receipt_mime          VARCHAR(50)  NULL,
  receipt_uploaded_at   DATETIME NULL,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_requests_employee (employee_id),
  CONSTRAINT fk_request_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
);
