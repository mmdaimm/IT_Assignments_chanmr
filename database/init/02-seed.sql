SET NAMES utf8mb4;

INSERT INTO employees
(employee_code, first_name, last_name, department, location, email, phone, status)
VALUES
('EMP001', 'สมชาย', 'ใจดี', 'IT', 'Bangkok', 'somchai@company.com', '081-111-1001', 'ACTIVE'),
('EMP002', 'สมหญิง', 'รักงาน', 'HR', 'Bangkok', 'somying@company.com', '081-111-1002', 'ACTIVE'),
('EMP003', 'กิตติ', 'พัฒนกิจ', 'Accounting', 'Bangkok', 'kitti@company.com', '081-111-1003', 'ACTIVE'),
('EMP004', 'วราภรณ์', 'สุขสันต์', 'Marketing', 'Bangkok', 'woraporn@company.com', '081-111-1004', 'ACTIVE'),
('EMP005', 'ธนกร', 'มีทรัพย์', 'IT', 'Bangkok', 'thanakorn@company.com', '081-111-1005', 'ACTIVE'),
('EMP006', 'ปวีณา', 'แสงทอง', 'Sales', 'Chiang Mai', 'paweena@company.com', '081-111-1006', 'ACTIVE'),
('EMP007', 'ณัฐพล', 'วงศ์ดี', 'IT', 'Bangkok', 'nattapon@company.com', '081-111-1007', 'ACTIVE'),
('EMP008', 'สุภาวดี', 'บุญมี', 'HR', 'Bangkok', 'supawadee@company.com', '081-111-1008', 'ACTIVE'),
('EMP009', 'อนุชา', 'ศรีสุข', 'Engineering', 'Rayong', 'anucha@company.com', '081-111-1009', 'ACTIVE'),
('EMP010', 'พิมพ์ชนก', 'วัฒนชัย', 'Marketing', 'Bangkok', 'pimchanok@company.com', '081-111-1010', 'ACTIVE'),
('EMP011', 'ชัยวัฒน์', 'ตั้งตรง', 'IT', 'Bangkok', 'chaiwat@company.com', '081-111-1011', 'ACTIVE'),
('EMP012', 'อรทัย', 'คำดี', 'Accounting', 'Chiang Mai', 'orathai@company.com', '081-111-1012', 'ACTIVE'),
('EMP013', 'ภาคภูมิ', 'เจริญผล', 'Sales', 'Bangkok', 'pakpoom@company.com', '081-111-1013', 'ACTIVE'),
('EMP014', 'เบญจพร', 'ทองคำ', 'HR', 'Rayong', 'benjaporn@company.com', '081-111-1014', 'ACTIVE'),
('EMP015', 'ธีรภัทร', 'วงศ์สกุล', 'Engineering', 'Bangkok', 'teerapat@company.com', '081-111-1015', 'ACTIVE'),
('EMP016', 'รัตนา', 'มั่นคง', 'Marketing', 'Bangkok', 'rattana@company.com', '081-111-1016', 'ACTIVE'),
('EMP017', 'เอกชัย', 'สุขใจ', 'IT', 'Chiang Mai', 'ekachai@company.com', '081-111-1017', 'ACTIVE'),
('EMP018', 'นภัสสร', 'ศรีทอง', 'Sales', 'Bangkok', 'napatsorn@company.com', '081-111-1018', 'ACTIVE'),
('EMP019', 'พงศกร', 'อินทร์แก้ว', 'Engineering', 'Rayong', 'pongsakorn@company.com', '081-111-1019', 'INACTIVE'),
('EMP020', 'ชลธิชา', 'พูลผล', 'Accounting', 'Bangkok', 'chonthicha@company.com', '081-111-1020', 'ACTIVE');

INSERT INTO devices
(device_name, device_type, brand, model, serial_number, teamview_id, color, cpu, vga, ram, hdd, monitor, picture, purchase_date, warranty_expiry, status, notes)
VALUES
('IT-Laptop-001', 'LAPTOP', 'Dell', 'Latitude 5440', 'SN-LAP-0001', '123456789', 'Silver', 'Intel Core i5-1345U', 'Intel Iris Xe', '16GB', '512GB SSD', '14 inch', 'laptop001.jpg', '2025-01-10', '2028-01-10', 'AVAILABLE', 'Laptop สำหรับงานทั่วไป'),
('IT-Laptop-002', 'LAPTOP', 'HP', 'ProBook 450 G10', 'SN-LAP-0002', '123456790', 'Silver', 'Intel Core i5-1335U', 'Intel Iris Xe', '16GB', '512GB SSD', '15.6 inch', 'laptop002.jpg', '2025-02-15', '2028-02-15', 'AVAILABLE', 'Laptop สำหรับพนักงาน'),
('IT-Laptop-003', 'LAPTOP', 'Lenovo', 'ThinkPad E14', 'SN-LAP-0003', '123456791', 'Black', 'Intel Core i7-1355U', 'Intel Iris Xe', '16GB', '1TB SSD', '14 inch', 'laptop003.jpg', '2024-06-20', '2027-06-20', 'AVAILABLE', 'Laptop สำหรับ Developer'),
('IT-Laptop-004', 'LAPTOP', 'ASUS', 'ExpertBook B1', 'SN-LAP-0004', '123456792', 'Black', 'Intel Core i5-1235U', 'Intel UHD', '8GB', '512GB SSD', '14 inch', 'laptop004.jpg', '2024-08-10', '2027-08-10', 'AVAILABLE', 'Laptop สำหรับ Office'),
('IT-Laptop-005', 'LAPTOP', 'Acer', 'Aspire 5', 'SN-LAP-0005', '123456793', 'Silver', 'Intel Core i5-12450H', 'Intel UHD', '16GB', '512GB SSD', '15.6 inch', 'laptop005.jpg', '2025-03-01', '2028-03-01', 'AVAILABLE', 'Laptop สำหรับงานทั่วไป'),
('IT-Desktop-001', 'DESKTOP', 'Dell', 'OptiPlex 7010', 'SN-DES-0001', '223456789', 'Black', 'Intel Core i5-13500', 'Intel UHD 770', '16GB', '512GB SSD', 'Dell 24 inch', 'desktop001.jpg', '2024-01-15', '2027-01-15', 'AVAILABLE', 'Desktop Office'),
('IT-Desktop-002', 'DESKTOP', 'HP', 'ProDesk 400 G9', 'SN-DES-0002', '223456790', 'Black', 'Intel Core i5-12500', 'Intel UHD 770', '16GB', '512GB SSD', 'HP 24 inch', 'desktop002.jpg', '2024-04-20', '2027-04-20', 'AVAILABLE', 'Desktop สำหรับบัญชี'),
('IT-Desktop-003', 'DESKTOP', 'Lenovo', 'ThinkCentre M70s', 'SN-DES-0003', '223456791', 'Black', 'Intel Core i7-12700', 'Intel UHD 770', '32GB', '1TB SSD', 'Lenovo 24 inch', 'desktop003.jpg', '2025-01-05', '2028-01-05', 'AVAILABLE', 'Desktop สำหรับ Developer'),
('IT-Desktop-004', 'DESKTOP', 'Acer', 'Veriton M4', 'SN-DES-0004', '223456792', 'Black', 'Intel Core i5-12400', 'Intel UHD 730', '16GB', '512GB SSD', 'Acer 24 inch', 'desktop004.jpg', '2023-05-10', '2026-05-10', 'REPAIR', 'รอเปลี่ยน Power Supply'),
('IT-Desktop-005', 'DESKTOP', 'Dell', 'OptiPlex 5000', 'SN-DES-0005', '223456793', 'Black', 'Intel Core i5-12500', 'Intel UHD 770', '8GB', '256GB SSD', 'Dell 22 inch', 'desktop005.jpg', '2022-02-10', '2025-02-10', 'RETIRED', 'อุปกรณ์หมดอายุการใช้งาน'),
('IT-Monitor-001', 'MONITOR', 'Dell', 'P2422H', 'SN-MON-0001', NULL, 'Black', NULL, NULL, NULL, NULL, '24 inch FHD', 'monitor001.jpg', '2024-01-10', '2027-01-10', 'AVAILABLE', 'Monitor IPS'),
('IT-Monitor-002', 'MONITOR', 'LG', '24MP400', 'SN-MON-0002', NULL, 'Black', NULL, NULL, NULL, NULL, '24 inch FHD', 'monitor002.jpg', '2024-03-10', '2027-03-10', 'AVAILABLE', 'Monitor IPS'),
('IT-Monitor-003', 'MONITOR', 'Samsung', 'S24R350', 'SN-MON-0003', NULL, 'Black', NULL, NULL, NULL, NULL, '24 inch FHD', 'monitor003.jpg', '2025-01-15', '2028-01-15', 'AVAILABLE', 'Monitor LED'),
('IT-Printer-001', 'PRINTER', 'HP', 'LaserJet Pro M404dn', 'SN-PRI-0001', NULL, 'White', NULL, NULL, NULL, NULL, NULL, 'printer001.jpg', '2024-02-01', '2027-02-01', 'AVAILABLE', 'เครื่องพิมพ์แผนก HR'),
('IT-Printer-002', 'PRINTER', 'Canon', 'imageCLASS LBP6030', 'SN-PRI-0002', NULL, 'White', NULL, NULL, NULL, NULL, NULL, 'printer002.jpg', '2023-06-01', '2026-06-01', 'AVAILABLE', 'เครื่องพิมพ์แผนกบัญชี'),
('IT-Phone-001', 'PHONE', 'Apple', 'iPhone 15', 'SN-PHO-0001', NULL, 'Black', 'A16 Bionic', NULL, '6GB', '128GB', '6.1 inch', 'phone001.jpg', '2025-01-20', '2026-01-20', 'AVAILABLE', 'โทรศัพท์สำหรับผู้บริหาร'),
('IT-Phone-002', 'PHONE', 'Samsung', 'Galaxy S24', 'SN-PHO-0002', NULL, 'Gray', 'Snapdragon 8 Gen 3', 'Adreno 750', '8GB', '256GB', '6.2 inch', 'phone002.jpg', '2025-02-20', '2026-02-20', 'AVAILABLE', 'โทรศัพท์สำหรับฝ่ายขาย'),
('IT-Network-001', 'NETWORK', 'Cisco', 'Catalyst 9200', 'SN-NET-0001', NULL, 'Gray', NULL, NULL, NULL, NULL, NULL, 'network001.jpg', '2024-01-01', '2027-01-01', 'AVAILABLE', 'Core Network Switch'),
('IT-Network-002', 'NETWORK', 'TP-Link', 'Archer AX73', 'SN-NET-0002', NULL, 'Black', NULL, NULL, NULL, NULL, NULL, 'network002.jpg', '2024-05-01', '2027-05-01', 'AVAILABLE', 'Wireless Router'),
('IT-DesktopSet-001', 'DESKTOP SET', 'Dell', 'OptiPlex 7010 Set', 'SN-SET-0001', '323456789', 'Black', 'Intel Core i5-13500', 'Intel UHD 770', '16GB', '512GB SSD', 'Dell 24 inch', 'desktopset001.jpg', '2025-01-01', '2028-01-01', 'AVAILABLE', 'ชุดคอมพิวเตอร์พร้อมจอ');

INSERT INTO device_assignments
(device_id, employee_id, assigned_at, returned_at, note)
VALUES
(1, 1, '2025-01-15', NULL, 'รับ Laptop สำหรับทำงาน'),
(2, 2, '2025-02-20', NULL, 'รับ Laptop สำหรับงาน HR'),
(3, 3, '2025-03-01', NULL, 'รับ Laptop สำหรับงานบัญชี'),
(4, 4, '2025-03-10', NULL, 'รับ Laptop สำหรับงาน Marketing'),
(5, 5, '2025-04-01', NULL, 'รับ Laptop สำหรับงาน IT'),
(6, 6, '2025-04-15', NULL, 'รับ Desktop สำหรับงาน Sales'),
(7, 7, '2025-05-01', NULL, 'รับ Desktop สำหรับงาน IT'),
(8, 8, '2025-05-10', NULL, 'รับ Desktop สำหรับงาน HR'),
(11, 9, '2025-06-01', NULL, 'รับ Monitor สำหรับงาน Engineering'),
(12, 10, '2025-06-15', NULL, 'รับ Monitor สำหรับงาน Marketing');

-- ตัวเลือกใน dropdown หน้า Setting: เพิ่มค่าที่มีอยู่ในข้อมูลตัวอย่างด้านบน (รันหลัง INSERT ข้อมูลเสมอ)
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
