-- ตารางของระบบ log in ด้วย LINE
-- API สร้างตารางเหล่านี้ให้เองตอนเริ่มทำงานด้วย (it_support_api/src/migrate.ts) แก้โครงสร้างต้องแก้ทั้งสองที่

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
  attempts     TINYINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at   DATETIME NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
