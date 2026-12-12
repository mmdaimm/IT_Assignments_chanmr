SET NAMES utf8mb4;

INSERT INTO employees
(employee_code, first_name, last_name, department, location, email, phone, status)
VALUES
('EMP001', 'Somchai', 'Jaidee', 'IT', 'Bangkok', 'somchai.j@company.com', '0812345001', 'ACTIVE'),
('EMP002', 'Somsri', 'Wongchai', 'HR', 'Bangkok', 'somsri.w@company.com', '0812345002', 'ACTIVE'),
('EMP003', 'Anan', 'Sukjai', 'Accounting', 'Bangkok', 'anan.s@company.com', '0812345003', 'ACTIVE'),
('EMP004', 'Pimchanok', 'Meesuk', 'Marketing', 'Bangkok', 'pimchanok.m@company.com', '0812345004', 'ACTIVE'),
('EMP005', 'Kittipong', 'Saengdao', 'IT', 'Pathum Thani', 'kittipong.s@company.com', '0812345005', 'ACTIVE'),
('EMP006', 'Nattaya', 'Phromma', 'Sales', 'Bangkok', 'nattaya.p@company.com', '0812345006', 'ACTIVE'),
('EMP007', 'Thanawat', 'Chaiyo', 'IT', 'Pathum Thani', 'thanawat.c@company.com', '0812345007', 'ACTIVE'),
('EMP008', 'Waraporn', 'Srisuk', 'HR', 'Bangkok', 'waraporn.s@company.com', '0812345008', 'ACTIVE'),
('EMP009', 'Phanuwat', 'Khamdee', 'Engineering', 'Chonburi', 'phanuwat.k@company.com', '0812345009', 'ACTIVE'),
('EMP010', 'Supaporn', 'Rattanakul', 'Accounting', 'Bangkok', 'supaporn.r@company.com', '0812345010', 'ACTIVE'),
('EMP011', 'Nirun', 'Boonmee', 'IT', 'Bangkok', 'nirun.b@company.com', '0812345011', 'ACTIVE'),
('EMP012', 'Kanyarat', 'Thongchai', 'Marketing', 'Pathum Thani', 'kanyarat.t@company.com', '0812345012', 'ACTIVE'),
('EMP013', 'Chatchai', 'Panyawat', 'Sales', 'Chonburi', 'chatchai.p@company.com', '0812345013', 'ACTIVE'),
('EMP014', 'Siriporn', 'Kaewdee', 'Engineering', 'Bangkok', 'siriporn.k@company.com', '0812345014', 'ACTIVE'),
('EMP015', 'Preecha', 'Suksan', 'IT', 'Bangkok', 'preecha.s@company.com', '0812345015', 'ACTIVE'),
('EMP016', 'Ratchanee', 'Maneerat', 'HR', 'Pathum Thani', 'ratchanee.m@company.com', '0812345016', 'INACTIVE'),
('EMP017', 'Apichat', 'Chaisri', 'Engineering', 'Chonburi', 'apichat.c@company.com', '0812345017', 'ACTIVE'),
('EMP018', 'Benjawan', 'Suwannarat', 'Accounting', 'Bangkok', 'benjawan.s@company.com', '0812345018', 'ACTIVE'),
('EMP019', 'Teerapat', 'Wattanakul', 'Sales', 'Pathum Thani', 'teerapat.w@company.com', '0812345019', 'INACTIVE'),
('EMP020', 'Ploy', 'Narakorn', 'Marketing', 'Bangkok', 'ploy.n@company.com', '0812345020', 'ACTIVE');


INSERT INTO devices
(device_type, brand, model, serial_number, teamview_id, color,
 cpu, vga, ram, hdd, monitor, picture,
 purchase_date, warranty_expiry, status, notes)
VALUES
('LAPTOP', 'Dell', 'Latitude 5440', 'SN-LAP-0001', '123456789', 'Black',
 'Intel Core i5-1345U', 'Intel Iris Xe', '16GB', '512GB SSD', '14 inch',
 'uploads/devices/dell-5440.jpg', '2024-01-15', '2027-01-15', 'AVAILABLE', 'Business laptop'),

('LAPTOP', 'HP', 'ProBook 440 G9', 'SN-LAP-0002', '123456790', 'Silver',
 'Intel Core i5-1235U', 'Intel Iris Xe', '16GB', '512GB SSD', '14 inch',
 'uploads/devices/hp-440.jpg', '2023-05-20', '2026-05-20', 'AVAILABLE', 'Office laptop'),

('DESKTOP', 'Dell', 'OptiPlex 7010', 'SN-DES-0003', NULL, 'Black',
 'Intel Core i7-13700', 'Intel UHD 770', '16GB', '1TB SSD', 'Dell 24 inch',
 'uploads/devices/dell-optiplex.jpg', '2024-03-10', '2027-03-10', 'AVAILABLE', 'Office workstation'),

('MONITOR', 'LG', '24MP400', 'SN-MON-0004', NULL, 'Black',
 NULL, NULL, NULL, NULL, '24 inch FHD',
 'uploads/devices/lg-24mp400.jpg', '2023-02-12', '2026-02-12', 'AVAILABLE', 'IPS Monitor'),

('PRINTER', 'HP', 'LaserJet Pro M404dn', 'SN-PRI-0005', NULL, 'White',
 NULL, NULL, NULL, NULL, NULL,
 'uploads/devices/hp-m404.jpg', '2023-06-15', '2026-06-15', 'AVAILABLE', 'Network printer'),

('PHONE', 'Apple', 'iPhone 14', 'SN-PHO-0006', NULL, 'Midnight',
 NULL, NULL, '6GB', '128GB', NULL,
 'uploads/devices/iphone14.jpg', '2024-02-01', '2025-02-01', 'AVAILABLE', 'Company mobile phone'),

('LAPTOP', 'Lenovo', 'ThinkPad E14 Gen 5', 'SN-LAP-0007', '123456791', 'Black',
 'Intel Core i5-1335U', 'Intel Iris Xe', '16GB', '512GB SSD', '14 inch',
 'uploads/devices/thinkpad-e14.jpg', '2024-04-20', '2027-04-20', 'AVAILABLE', 'Developer laptop'),

('DESKTOP', 'HP', 'ProDesk 400 G7', 'SN-DES-0008', NULL, 'Black',
 'Intel Core i5-10500', 'Intel UHD 630', '8GB', '512GB SSD', 'HP 22 inch',
 'uploads/devices/hp-prodesk.jpg', '2022-01-10', '2025-01-10', 'REPAIR', 'Power supply issue'),

('MONITOR', 'Dell', 'P2422H', 'SN-MON-0009', NULL, 'Black',
 NULL, NULL, NULL, NULL, '24 inch FHD',
 'uploads/devices/dell-p2422h.jpg', '2024-01-05', '2027-01-05', 'AVAILABLE', 'Office monitor'),

('LAPTOP', 'ASUS', 'ExpertBook B1', 'SN-LAP-0010', '123456792', 'Grey',
 'Intel Core i5-1235U', 'Intel UHD', '8GB', '512GB SSD', '15.6 inch',
 'uploads/devices/asus-b1.jpg', '2023-08-15', '2026-08-15', 'AVAILABLE', 'Sales laptop'),

('NETWORK', 'TP-Link', 'TL-SG1024D', 'SN-NET-0011', NULL, 'Black',
 NULL, NULL, NULL, NULL, NULL,
 'uploads/devices/tplink-switch.jpg', '2023-04-01', '2026-04-01', 'AVAILABLE', '24 Port Switch'),

('PHONE', 'Samsung', 'Galaxy S23', 'SN-PHO-0012', NULL, 'Black',
 NULL, NULL, '8GB', '256GB', NULL,
 'uploads/devices/s23.jpg', '2024-03-01', '2025-03-01', 'AVAILABLE', 'Company smartphone'),

('LAPTOP', 'Dell', 'Latitude 5430', 'SN-LAP-0013', '123456793', 'Grey',
 'Intel Core i5-1245U', 'Intel Iris Xe', '16GB', '512GB SSD', '14 inch',
 'uploads/devices/latitude5430.jpg', '2022-05-10', '2025-05-10', 'RETIRED', 'Old generation laptop'),

('DESKTOP', 'Lenovo', 'ThinkCentre M70s', 'SN-DES-0014', NULL, 'Black',
 'Intel Core i5-11400', 'Intel UHD 730', '16GB', '512GB SSD', 'Lenovo 24 inch',
 'uploads/devices/thinkcentre.jpg', '2023-07-10', '2026-07-10', 'AVAILABLE', 'Office desktop'),

('MONITOR', 'Samsung', 'S24R350', 'SN-MON-0015', NULL, 'Black',
 NULL, NULL, NULL, NULL, '24 inch FHD',
 'uploads/devices/samsung-s24.jpg', '2022-11-10', '2025-11-10', 'AVAILABLE', 'Standard monitor'),

('LAPTOP', 'HP', 'EliteBook 840 G10', 'SN-LAP-0016', '123456794', 'Silver',
 'Intel Core i7-1355U', 'Intel Iris Xe', '32GB', '1TB SSD', '14 inch',
 'uploads/devices/elitebook840.jpg', '2024-06-01', '2027-06-01', 'AVAILABLE', 'High performance laptop'),

('PRINTER', 'Brother', 'HL-L2375DW', 'SN-PRI-0017', NULL, 'Grey',
 NULL, NULL, NULL, NULL, NULL,
 'uploads/devices/brother-printer.jpg', '2023-09-01', '2026-09-01', 'AVAILABLE', 'Laser printer'),

('LAPTOP', 'Acer', 'TravelMate P2', 'SN-LAP-0018', '123456795', 'Black',
 'Intel Core i5-1235U', 'Intel Iris Xe', '16GB', '512GB SSD', '15.6 inch',
 'uploads/devices/acer-p2.jpg', '2023-10-15', '2026-10-15', 'AVAILABLE', 'Office laptop'),

('NETWORK', 'Cisco', 'CBS250-24T-4G', 'SN-NET-0019', NULL, 'Black',
 NULL, NULL, NULL, NULL, NULL,
 'uploads/devices/cisco-switch.jpg', '2024-01-20', '2027-01-20', 'AVAILABLE', 'Managed switch'),

('LAPTOP', 'Lenovo', 'ThinkPad L14 Gen 2', 'SN-LAP-0020', '123456796', 'Black',
 'Intel Core i5-1135G7', 'Intel Iris Xe', '8GB', '256GB SSD', '14 inch',
 'uploads/devices/thinkpad-l14.jpg', '2021-05-10', '2024-05-10', 'RETIRED', 'End of life');


 INSERT INTO device_assignments
(device_id, employee_id, assigned_at, returned_at, note)
VALUES
(1, 1, '2024-02-01', NULL, 'Assigned laptop to IT employee'),
(2, 2, '2023-06-01', '2024-12-15', 'Returned laptop after replacement'),
(3, 3, '2024-04-01', NULL, 'Assigned desktop for accounting'),
(4, 4, '2023-03-01', NULL, 'Assigned monitor for marketing'),
(5, 5, '2023-07-01', NULL, 'Shared office printer'),
(6, 6, '2024-02-10', NULL, 'Assigned company mobile phone'),
(7, 7, '2024-05-01', NULL, 'Developer laptop assignment'),
(8, 8, '2022-02-01', '2023-08-15', 'Returned for repair'),
(9, 9, '2024-02-15', NULL, 'Assigned monitor for engineering'),
(10, 10, '2023-09-01', NULL, 'Assigned laptop for sales'),
(11, 11, '2023-05-01', NULL, 'Network switch assigned to IT'),
(12, 12, '2024-03-15', NULL, 'Assigned smartphone'),
(13, 13, '2022-06-01', '2024-01-15', 'Old laptop returned'),
(14, 14, '2023-08-01', NULL, 'Assigned desktop for engineering'),
(15, 15, '2023-01-01', '2024-06-30', 'Monitor returned after replacement'),
(16, 16, '2024-06-15', NULL, 'Assigned high performance laptop'),
(17, 17, '2023-10-01', NULL, 'Assigned printer'),
(18, 18, '2023-11-01', NULL, 'Assigned laptop for accounting'),
(19, 19, '2024-02-01', '2024-08-31', 'Network equipment returned'),
(20, 20, '2021-06-01', '2023-12-31', 'Retired laptop returned');