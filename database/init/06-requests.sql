-- ใบคำขอเบิก/ยืม/คืน/โอนย้ายอุปกรณ์ IT ที่พนักงานส่งจากหน้า "ขอเบิกอุปกรณ์"
-- API สร้างตารางนี้ให้เองตอนเริ่มทำงานด้วย (it_support_api/src/migrate.ts) แก้โครงสร้างต้องแก้ทั้งสองที่
-- ข้อมูลผู้ขอ (ชื่อ แผนก ฯลฯ) เก็บค่า ณ วันที่ขอไว้ในใบ เอกสารที่พิมพ์ซ้ำภายหลังจึงไม่เปลี่ยนตามโปรไฟล์

CREATE TABLE IF NOT EXISTS device_requests (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_no     VARCHAR(30)  NOT NULL UNIQUE,          -- REQ-YYYYMMDD-XXXXXX
  employee_id    INT UNSIGNED NOT NULL,
  requester_name VARCHAR(201) NOT NULL,
  employee_code  VARCHAR(20)  NOT NULL,
  department     VARCHAR(100) NULL,
  location       VARCHAR(100) NULL,
  phone          VARCHAR(20)  NULL,
  request_type   ENUM('WITHDRAW','BORROW','RETURN','TRANSFER') NOT NULL DEFAULT 'WITHDRAW',
  device_type    VARCHAR(100) NOT NULL,
  quantity       SMALLINT UNSIGNED NOT NULL,
  needed_date    DATE NOT NULL,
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
  review_note        VARCHAR(255) NULL,                  -- เหตุผล (บังคับตอนไม่อนุมัติ/ยกเลิก)
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_requests_employee (employee_id),
  CONSTRAINT fk_request_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
);
