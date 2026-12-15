-- API สร้างตารางนี้ให้เองตอนเริ่มทำงานด้วย (it_support_api/src/migrate.ts) แก้โครงสร้างต้องแก้ทั้งสองที่
CREATE TABLE IF NOT EXISTS device_pictures (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id  INT UNSIGNED NOT NULL,
  slot_key   VARCHAR(50) NOT NULL,   -- เก็บชื่อช่อง เช่น 'front', 'back', 'serial', 'extra1', 'extra2'
  file_path  VARCHAR(255) NOT NULL,  -- เก็บ URL Path เช่น '/uploads/devices/1734250000-front.jpg'
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_device_slot (device_id, slot_key),
  CONSTRAINT fk_pic_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
);