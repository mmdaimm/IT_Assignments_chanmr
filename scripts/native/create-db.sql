-- สร้างฐานข้อมูลและ user ของระบบ (คู่มือ DEPLOY.md)
-- native/setup.mjs สร้างไฟล์ create-db-filled.sql ที่ใส่รหัสผ่านให้แล้ว ใช้ไฟล์นั้นแทนไฟล์นี้
-- user ของระบบได้สิทธิ์เฉพาะฐานข้อมูลนี้ และเท่าที่โปรแกรมใช้ (อ่าน/เขียนข้อมูล + ปรับโครงสร้างตอนอัปเดตเวอร์ชัน)
CREATE DATABASE IF NOT EXISTS it_support CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'it_support'@'localhost' IDENTIFIED BY 'เปลี่ยนรหัสผ่านนี้';
CREATE USER IF NOT EXISTS 'it_support'@'127.0.0.1' IDENTIFIED BY 'เปลี่ยนรหัสผ่านนี้';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON it_support.* TO 'it_support'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON it_support.* TO 'it_support'@'127.0.0.1';
