export type SidebarItem = {
  id: string;
  label: string;
  iconKey: string;
  children?: string[];
};

export type SidebarSection = {
  title: string;
  items: SidebarItem[];
};

export const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    title: "MENU",
    items: [
      { id: "home", label: "หน้าหลัก", iconKey: "home" },
      { id: "devices", label: "รายชื่ออุปกรณ์", iconKey: "laptop" },
      { id: "employees", label: "รายชื่อพนักงาน", iconKey: "users" },
      { id: "device-pairing", label: "จับคู่อุปกรณ์", iconKey: "link-2" },
      { id: "settings", label: "Setting", iconKey: "settings" },
    ],
  },
];

export const KPI_CARDS = [
  {
    id: "revenue",
    title: "Total Revenue",
    value: "$284,520",
    change: "18.2%",
    subtitle: "vs last month",
    gradientClass: "gradient-primary",
    iconKey: "dollar-sign",
  },
  {
    id: "users",
    title: "Active Users",
    value: "12,842",
    change: "12.5%",
    subtitle: "vs last month",
    gradientClass: "gradient-success",
    iconKey: "users",
  },
  {
    id: "orders",
    title: "Total Orders",
    value: "3,456",
    change: "8.7%",
    subtitle: "vs last month",
    gradientClass: "gradient-ocean",
    iconKey: "shopping-cart",
  },
  {
    id: "conversion",
    title: "Conversion Rate",
    value: "4.28%",
    change: "2.1%",
    subtitle: "vs last month",
    gradientClass: "gradient-sunset",
    iconKey: "trending-up",
  },
];

export const DEPARTMENT_LINKS = [
  {
    id: "analytics",
    title: "Analytics",
    subtitle: "Traffic & engagement",
    iconKey: "chart-column",
    colorClass: "text-indigo-500",
  },
  {
    id: "crm",
    title: "CRM",
    subtitle: "Leads & deals",
    iconKey: "users",
    colorClass: "text-emerald-500",
  },
  {
    id: "ecommerce-dash",
    title: "E-commerce",
    subtitle: "Sales & orders",
    iconKey: "shopping-bag",
    colorClass: "text-orange-500",
  },
  {
    id: "lms",
    title: "LMS",
    subtitle: "Courses & students",
    iconKey: "graduation-cap",
    colorClass: "text-purple-500",
  },
  {
    id: "management",
    title: "Management",
    subtitle: "Projects & tasks",
    iconKey: "briefcase",
    colorClass: "text-cyan-500",
  },
  {
    id: "support-dash",
    title: "Support Desk",
    subtitle: "Tickets & resolution",
    iconKey: "headphones",
    colorClass: "text-pink-500",
  },
];

export const REVENUE_ORDERS_DATA = [
  { month: "Jan", revenue: 28500, orders: 320 },
  { month: "Feb", revenue: 34200, orders: 390 },
  { month: "Mar", revenue: 31800, orders: 365 },
  { month: "Apr", revenue: 41500, orders: 470 },
  { month: "May", revenue: 39200, orders: 445 },
  { month: "Jun", revenue: 48600, orders: 540 },
  { month: "Jul", revenue: 46100, orders: 515 },
  { month: "Aug", revenue: 54620, orders: 611 },
];

export const SITE_TRAFFIC_DATA = [
  { day: "Mon", visits: 3200 },
  { day: "Tue", visits: 4100 },
  { day: "Wed", visits: 3800 },
  { day: "Thu", visits: 5200 },
  { day: "Fri", visits: 4600 },
  { day: "Sat", visits: 3100 },
  { day: "Sun", visits: 2800 },
];

export const SALES_PIPELINE_DATA = [
  { stage: "Lead", count: 48, amount: "$142K" },
  { stage: "Qualified", count: 32, amount: "$380K" },
  { stage: "Proposal", count: 18, amount: "$520K" },
  { stage: "Negotiation", count: 12, amount: "$680K" },
  { stage: "Won", count: 8, amount: "$310K" },
];

export const SUPPORT_TICKETS_DATA = [
  { day: "Mon", open: 18, resolved: 14 },
  { day: "Tue", open: 22, resolved: 19 },
  { day: "Wed", open: 16, resolved: 21 },
  { day: "Thu", open: 20, resolved: 17 },
  { day: "Fri", open: 15, resolved: 23 },
  { day: "Sat", open: 9, resolved: 12 },
  { day: "Sun", open: 7, resolved: 11 },
];

export const SUPPORT_SUMMARY = [
  { label: "Open", value: "45", colorClass: "text-destructive" },
  { label: "In Progress", value: "12", colorClass: "text-warning" },
  { label: "Resolved Today", value: "23", colorClass: "text-success" },
  { label: "Avg Response", value: "2h 14m", colorClass: "text-foreground" },
];

export const COURSE_PERFORMANCE = [
  { name: "React Masterclass", students: "1,240", completion: 78 },
  { name: "Node.js Advanced", students: "890", completion: 65 },
  { name: "UI/UX Design", students: "1,580", completion: 82 },
  { name: "Python for Data", students: "720", completion: 54 },
  { name: "DevOps Pipeline", students: "460", completion: 71 },
];

export const PROJECT_PROGRESS = [
  { name: "Website Redesign", percent: 82, barClass: "bg-primary" },
  { name: "Mobile App v2.0", percent: 48, barClass: "bg-success" },
  {
    name: "API Migration",
    percent: 91,
    barClass: "bg-gradient-to-r from-primary via-purple-500 to-pink-500",
  },
  { name: "CRM Integration", percent: 35, barClass: "bg-info" },
  { name: "Analytics Platform", percent: 64, barClass: "bg-warning" },
];

export type OrderStatus = "delivered" | "shipped" | "processing" | "pending";

export const RECENT_ORDERS: {
  initials: string;
  customer: string;
  orderId: string;
  timeAgo: string;
  amount: string;
  status: OrderStatus;
}[] = [
  {
    initials: "SJ",
    customer: "Sarah Johnson",
    orderId: "#ORD-7821",
    timeAgo: "2 min ago",
    amount: "$1,299.99",
    status: "delivered",
  },
  {
    initials: "MC",
    customer: "Mike Chen",
    orderId: "#ORD-7820",
    timeAgo: "15 min ago",
    amount: "$849.50",
    status: "shipped",
  },
  {
    initials: "ED",
    customer: "Emily Davis",
    orderId: "#ORD-7819",
    timeAgo: "1 hour ago",
    amount: "$2,490.00",
    status: "processing",
  },
  {
    initials: "AK",
    customer: "Alex Kim",
    orderId: "#ORD-7818",
    timeAgo: "2 hours ago",
    amount: "$599.99",
    status: "pending",
  },
  {
    initials: "LW",
    customer: "Lisa Wang",
    orderId: "#ORD-7817",
    timeAgo: "3 hours ago",
    amount: "$1,790.00",
    status: "delivered",
  },
];

export const LIVE_ACTIVITIES = [
  {
    id: 1,
    text: "New order #7821 placed by Sarah Johnson",
    timeAgo: "2 min ago",
    iconKey: "shopping-cart",
    badgeClass: "bg-primary/10 text-primary",
  },
  {
    id: 2,
    text: "New customer registered: Mike Chen",
    timeAgo: "15 min ago",
    iconKey: "users",
    badgeClass: "bg-success/10 text-success",
  },
  {
    id: 3,
    text: "Payment received: $2,490 from Emily Davis",
    timeAgo: "1 hour ago",
    iconKey: "credit-card",
    badgeClass: "bg-warning/10 text-warning",
  },
  {
    id: 4,
    text: "Order #7815 shipped via FedEx Express",
    timeAgo: "2 hours ago",
    iconKey: "package",
    badgeClass: "bg-info/10 text-info",
  },
  {
    id: 5,
    text: "Product 'MacBook Pro' reached 1K views today",
    timeAgo: "3 hours ago",
    iconKey: "eye",
    badgeClass: "bg-purple-100 text-purple-600 dark:bg-purple-500/10 dark:text-purple-400",
  },
  {
    id: 6,
    text: "Weekly revenue report generated for admins",
    timeAgo: "4 hours ago",
    iconKey: "activity",
    badgeClass: "bg-pink-100 text-pink-600 dark:bg-pink-500/10 dark:text-pink-400",
  },
];

export const BOTTOM_STATS = [
  {
    label: "Customer Retention",
    value: "94.2%",
    iconKey: "user-check",
    badgeClass: "bg-primary/10 text-primary",
  },
  {
    label: "Avg Order Value",
    value: "$186.40",
    iconKey: "dollar-sign",
    badgeClass: "bg-success/10 text-success",
  },
  {
    label: "Course Completion",
    value: "72.8%",
    iconKey: "graduation-cap",
    badgeClass: "bg-warning/10 text-warning",
  },
  {
    label: "CSAT Score",
    value: "4.6/5.0",
    iconKey: "headphones",
    badgeClass: "bg-info/10 text-info",
  },
];

export const NOTIFICATIONS = [
  {
    id: 1,
    title: "New enterprise deal closed",
    detail: "Acme Corp upgraded to Annual Pro ($18,400)",
    time: "4m ago",
    unread: true,
  },
  {
    id: 2,
    title: "Support SLA alert resolved",
    detail: "Ticket #4412 closed in 1h 12m",
    time: "28m ago",
    unread: true,
  },
  {
    id: 3,
    title: "Weekly LMS digest ready",
    detail: "4,890 active learners this week (+9%)",
    time: "2h ago",
    unread: false,
  },
];

export type DeviceType = "Notebook" | "Computer PC" | "Monitor" | "Printer";
export type DeviceStatus = "active" | "maintenance" | "inactive";

export type PairedDevice = {
  id: number;
  serialNo: string;
  assetCode: string;
  employeeName: string;
  department: string;
  deviceType: DeviceType;
  status: DeviceStatus;
};

export const DEVICE_TYPES: DeviceType[] = [
  "Notebook",
  "Computer PC",
  "Monitor",
  "Printer",
];

export const DEVICE_STATUS_LABELS: Record<DeviceStatus, string> = {
  active: "กำลังใช้งาน",
  maintenance: "ส่งซ่อม",
  inactive: "ไม่ได้ใช้งาน",
};

export const PAIRED_DEVICES: PairedDevice[] = [
  {
    id: 1,
    serialNo: "DR79PY3",
    assetCode: "CMR1545",
    employeeName: "สายธาร",
    department: "บัญชีและการเงิน",
    deviceType: "Notebook",
    status: "active",
  },
  {
    id: 2,
    serialNo: "5CD13655CG",
    assetCode: "CMR1291",
    employeeName: "ธวัชชัย",
    department: "วิศวกรรมซ่อมบำรุง",
    deviceType: "Notebook",
    status: "active",
  },
  {
    id: 3,
    serialNo: "1SMG4Y3",
    assetCode: "CMR1454",
    employeeName: "ฟาติมา",
    department: "ทรัพยากรบุคคล",
    deviceType: "Notebook",
    status: "active",
  },
  {
    id: 4,
    serialNo: "60ZZ9X3",
    assetCode: "CMR1543",
    employeeName: "พัฒน์ธนันตร์",
    department: "ฝ่ายขายและการตลาด",
    deviceType: "Notebook",
    status: "active",
  },
  {
    id: 5,
    serialNo: "MCWL3B2KN5N1211500257",
    assetCode: "CMR1302",
    employeeName: "จุฑามาส",
    department: "ธุรการและจัดซื้อ",
    deviceType: "Computer PC",
    status: "active",
  },
  {
    id: 6,
    serialNo: "Gigabyte Technology H610MK",
    assetCode: "CMR1110",
    employeeName: "วัชรภากร",
    department: "คลังสินค้า",
    deviceType: "Computer PC",
    status: "active",
  },
  {
    id: 7,
    serialNo: "J8XMLY3",
    assetCode: "CMR1465",
    employeeName: "ชยภัทร์",
    department: "IT Support",
    deviceType: "Computer PC",
    status: "active",
  },
  {
    id: 8,
    serialNo: "B660M Pro RS",
    assetCode: "CMR1183",
    employeeName: "สุชาดา",
    department: "บัญชีและการเงิน",
    deviceType: "Computer PC",
    status: "active",
  },
  {
    id: 9,
    serialNo: "8P29PY3",
    assetCode: "CMR2083",
    employeeName: "รณชัย",
    department: "ปฏิบัติการภาคสนาม",
    deviceType: "Notebook",
    status: "active",
  },
  {
    id: 10,
    serialNo: "52NRKD000386087",
    assetCode: "CMR1412",
    employeeName: "ทศพล",
    department: "วิศวกรรมซ่อมบำรุง",
    deviceType: "Notebook",
    status: "active",
  },
  {
    id: 11,
    serialNo: "PF3X9K12",
    assetCode: "CMR1604",
    employeeName: "กัญญาณัฐ",
    department: "ฝ่ายขายและการตลาด",
    deviceType: "Monitor",
    status: "maintenance",
  },
  {
    id: 12,
    serialNo: "CN09R81X",
    assetCode: "CMR1078",
    employeeName: "ณัฐพงษ์",
    department: "ธุรการและจัดซื้อ",
    deviceType: "Printer",
    status: "active",
  },
];

export type InventoryDeviceStatus =
  | "available"
  | "assigned"
  | "maintenance"
  | "retired";

export type DeviceAttachments = {
  requisitionForm?: string;
  receiptForm?: string;
  devicePhoto1?: string;
  devicePhoto2?: string;
  devicePhoto3?: string;
};

export type InventoryDevice = {
  id: number;
  serialNo: string;
  deviceTitle: string;
  modelName: string;
  brand: string;
  color?: string;
  cpu?: string;
  ram?: string;
  vga?: string;
  harddisk?: string;
  monitor?: string;
  teamViewer?: string;
  notes?: string;
  attachments?: DeviceAttachments;
  deviceType: DeviceType | "Network/AV";
  purchaseDate: string;
  warrantyUntil: string;
  status: InventoryDeviceStatus;
};

export const INVENTORY_DEVICE_TYPES: (DeviceType | "Network/AV")[] = [
  "Notebook",
  "Computer PC",
  "Monitor",
  "Printer",
  "Network/AV",
];

export const INVENTORY_STATUS_LABELS: Record<InventoryDeviceStatus, string> = {
  available: "ใช้งาน",
  assigned: "ถูกเบิกใช้งาน",
  maintenance: "ส่งซ่อม",
  retired: "ไม่ใช้งาน",
};

export const CPU_OPTIONS = [
  "Intel Core i3-12100",
  "Intel Core i5-13400",
  "Intel Core i5-1335U",
  "Intel Core i7-1365U",
  "Intel Core i7-13700",
  "AMD Ryzen 5 5600G",
  "AMD Ryzen 7 7730U",
  "Apple M2",
  "ไม่ระบุ",
];

export const RAM_OPTIONS = [
  "4 GB",
  "8 GB",
  "16 GB",
  "32 GB",
  "64 GB",
  "ไม่ระบุ",
];

export const HARDDISK_OPTIONS = [
  "256 GB SSD",
  "512 GB SSD",
  "1 TB SSD",
  "1 TB HDD",
  "2 TB HDD",
  "ไม่ระบุ",
];

export const MONITOR_OPTIONS = [
  '19"',
  '21.5"',
  '24"',
  '27"',
  "Built-in Laptop Display",
  "ไม่มีหน้าจอ",
];

export const MOCK_DEVICES: InventoryDevice[] = [
  {
    id: 1,
    serialNo: "SN-DL-5440-01",
    deviceTitle: "โน้ตบุ๊ก Dell Latitude 5440",
    modelName: "Latitude 5440",
    brand: "Dell",
    color: "เทา",
    cpu: "Intel Core i5-1335U",
    ram: "16 GB",
    vga: "Intel Iris Xe",
    harddisk: "512 GB SSD",
    monitor: "Built-in Laptop Display",
    deviceType: "Notebook",
    purchaseDate: "2024-03-15",
    warrantyUntil: "2027-03-15",
    status: "assigned",
  },
  {
    id: 2,
    serialNo: "SN-HP-450G10-02",
    deviceTitle: "โน้ตบุ๊ก HP ProBook 450 G10",
    modelName: "ProBook 450 G10",
    brand: "HP",
    color: "เงิน",
    cpu: "Intel Core i5-1335U",
    ram: "16 GB",
    vga: "Intel UHD Graphics",
    harddisk: "512 GB SSD",
    monitor: "Built-in Laptop Display",
    deviceType: "Notebook",
    purchaseDate: "2024-06-10",
    warrantyUntil: "2027-06-10",
    status: "available",
  },
  {
    id: 3,
    serialNo: "SN-LN-X1C-03",
    deviceTitle: "โน้ตบุ๊ก Lenovo ThinkPad X1 Carbon",
    modelName: "ThinkPad X1 Carbon",
    brand: "Lenovo",
    color: "ดำ",
    cpu: "Intel Core i7-1365U",
    ram: "16 GB",
    vga: "Intel Iris Xe",
    harddisk: "1 TB SSD",
    monitor: "Built-in Laptop Display",
    deviceType: "Notebook",
    purchaseDate: "2023-11-20",
    warrantyUntil: "2026-11-20",
    status: "assigned",
  },
  {
    id: 4,
    serialNo: "SN-AP-MBAM2-04",
    deviceTitle: "โน้ตบุ๊ก Apple MacBook Air M2",
    modelName: "MacBook Air M2",
    brand: "Apple",
    color: "Midnight",
    cpu: "Apple M2",
    ram: "16 GB",
    vga: "Apple 8-Core GPU",
    harddisk: "512 GB SSD",
    monitor: "Built-in Laptop Display",
    deviceType: "Notebook",
    purchaseDate: "2025-01-08",
    warrantyUntil: "2028-01-08",
    status: "available",
  },
  {
    id: 5,
    serialNo: "SN-PC-H610-05",
    deviceTitle: "คอมพิวเตอร์ตั้งโต๊ะ Gigabyte H610MK",
    modelName: "H610MK / i5-13400",
    brand: "Gigabyte",
    color: "ดำ",
    cpu: "Intel Core i5-13400",
    ram: "16 GB",
    vga: "Intel UHD 730",
    harddisk: "512 GB SSD",
    monitor: '24"',
    deviceType: "Computer PC",
    purchaseDate: "2024-02-12",
    warrantyUntil: "2027-02-12",
    status: "assigned",
  },
  {
    id: 6,
    serialNo: "SN-PC-B660-06",
    deviceTitle: "คอมพิวเตอร์ตั้งโต๊ะ ASRock B660M Pro RS",
    modelName: "B660M Pro RS",
    brand: "ASRock",
    color: "ดำ",
    cpu: "Intel Core i7-13700",
    ram: "32 GB",
    vga: "Nvidia RTX 3060",
    harddisk: "1 TB SSD",
    monitor: '27"',
    deviceType: "Computer PC",
    purchaseDate: "2023-08-05",
    warrantyUntil: "2026-08-05",
    status: "assigned",
  },
  {
    id: 7,
    serialNo: "SN-AS-D700-07",
    deviceTitle: "คอมพิวเตอร์ตั้งโต๊ะ ASUS ExpertCenter D7",
    modelName: "ExpertCenter D7",
    brand: "ASUS",
    color: "ดำ",
    cpu: "Intel Core i5-13400",
    ram: "16 GB",
    vga: "Intel UHD 730",
    harddisk: "512 GB SSD",
    monitor: '24"',
    deviceType: "Computer PC",
    purchaseDate: "2025-02-18",
    warrantyUntil: "2028-02-18",
    status: "available",
  },
  {
    id: 8,
    serialNo: "SN-MN-P2422-08",
    deviceTitle: 'หน้าจอคอม Dell P2422H 24" IPS',
    modelName: "P2422H",
    brand: "Dell",
    color: "ดำ",
    cpu: "ไม่ระบุ",
    ram: "ไม่ระบุ",
    vga: "-",
    harddisk: "ไม่ระบุ",
    monitor: '24"',
    deviceType: "Monitor",
    purchaseDate: "2024-04-22",
    warrantyUntil: "2027-04-22",
    status: "maintenance",
  },
  {
    id: 9,
    serialNo: "SN-MN-LG27-09",
    deviceTitle: 'หน้าจอคอม LG UltraFine 27" 4K',
    modelName: "UltraFine 27",
    brand: "LG",
    color: "ดำ",
    cpu: "ไม่ระบุ",
    ram: "ไม่ระบุ",
    vga: "-",
    harddisk: "ไม่ระบุ",
    monitor: '27"',
    deviceType: "Monitor",
    purchaseDate: "2024-09-14",
    warrantyUntil: "2027-09-14",
    status: "available",
  },
  {
    id: 10,
    serialNo: "SN-PR-BR2375-10",
    deviceTitle: "เครื่องปริ้น Brother HL-L2375DW",
    modelName: "HL-L2375DW",
    brand: "Brother",
    color: "ดำ",
    cpu: "ไม่ระบุ",
    ram: "ไม่ระบุ",
    vga: "-",
    harddisk: "ไม่ระบุ",
    monitor: "ไม่มีหน้าจอ",
    deviceType: "Printer",
    purchaseDate: "2023-05-01",
    warrantyUntil: "2026-05-01",
    status: "assigned",
  },
  {
    id: 11,
    serialNo: "SN-PR-EP3250-11",
    deviceTitle: "เครื่องปริ้น Epson EcoTank L3250",
    modelName: "EcoTank L3250",
    brand: "Epson",
    color: "ดำ",
    cpu: "ไม่ระบุ",
    ram: "ไม่ระบุ",
    vga: "-",
    harddisk: "ไม่ระบุ",
    monitor: "ไม่มีหน้าจอ",
    deviceType: "Printer",
    purchaseDate: "2022-07-19",
    warrantyUntil: "2025-07-19",
    status: "retired",
  },
  {
    id: 12,
    serialNo: "SN-NW-MK4011-12",
    deviceTitle: "อุปกรณ์เครือข่าย MikroTik RB4011",
    modelName: "RB4011iGS+",
    brand: "MikroTik",
    color: "ดำ",
    cpu: "ไม่ระบุ",
    ram: "ไม่ระบุ",
    vga: "-",
    harddisk: "ไม่ระบุ",
    monitor: "ไม่มีหน้าจอ",
    deviceType: "Network/AV",
    purchaseDate: "2024-10-03",
    warrantyUntil: "2027-10-03",
    status: "assigned",
  },
];

export type EmployeeStatus = "active" | "probation" | "resigned";

export type EmployeeRecord = {
  id: number;
  empCode: string;
  fullName: string;
  department: string;
  position: string;
  phone: string;
  email: string;
  status: EmployeeStatus;
};

export const EMPLOYEE_DEPARTMENTS = [
  "IT",
  "HR",
  "Accounting",
  "Marketing",
  "Sales",
  "Engineering",
];

export const EMPLOYEE_STATUS_LABELS: Record<EmployeeStatus, string> = {
  active: "ปฏิบัติงาน",
  probation: "ทดลองงาน",
  resigned: "ลาออก",
};

export const MOCK_EMPLOYEES: EmployeeRecord[] = [
  {
    id: 1,
    empCode: "CMR1545",
    fullName: "สายธาร วัฒนากูล",
    department: "บัญชีและการเงิน",
    position: "Senior Accountant",
    phone: "081-234-5601",
    email: "saitharn@chanmr.co.th",
    status: "active",
  },
  {
    id: 2,
    empCode: "CMR1291",
    fullName: "ธวัชชัย ศรีสวัสดิ์",
    department: "วิศวกรรมซ่อมบำรุง",
    position: "Maintenance Engineer",
    phone: "081-234-5602",
    email: "thawatchai@chanmr.co.th",
    status: "active",
  },
  {
    id: 3,
    empCode: "CMR1454",
    fullName: "ฟาติมา มะหะหมัด",
    department: "ทรัพยากรบุคคล",
    position: "HR Specialist",
    phone: "081-234-5603",
    email: "fatima@chanmr.co.th",
    status: "active",
  },
  {
    id: 4,
    empCode: "CMR1543",
    fullName: "พัฒน์ธนันตร์ กิตติพร",
    department: "ฝ่ายขายและการตลาด",
    position: "Sales Executive",
    phone: "081-234-5604",
    email: "pattanan@chanmr.co.th",
    status: "active",
  },
  {
    id: 5,
    empCode: "CMR1302",
    fullName: "จุฑามาส เจริญสุข",
    department: "ธุรการและจัดซื้อ",
    position: "Procurement Officer",
    phone: "081-234-5605",
    email: "juthamas@chanmr.co.th",
    status: "active",
  },
  {
    id: 6,
    empCode: "CMR1110",
    fullName: "วัชรภากร อินทร์แก้ว",
    department: "คลังสินค้า",
    position: "Warehouse Supervisor",
    phone: "081-234-5606",
    email: "watcharaporn@chanmr.co.th",
    status: "active",
  },
  {
    id: 7,
    empCode: "CMR1465",
    fullName: "ชยภัทร์ พงศ์ไพบูลย์",
    department: "IT Support",
    position: "IT Support Officer",
    phone: "081-234-5607",
    email: "chayaphat@chanmr.co.th",
    status: "active",
  },
  {
    id: 8,
    empCode: "CMR1183",
    fullName: "สุชาดา รัตนวงศ์",
    department: "บัญชีและการเงิน",
    position: "Accounting Officer",
    phone: "081-234-5608",
    email: "suchada@chanmr.co.th",
    status: "active",
  },
  {
    id: 9,
    empCode: "CMR2083",
    fullName: "รณชัย บุญมี",
    department: "ปฏิบัติการภาคสนาม",
    position: "Field Technician",
    phone: "081-234-5609",
    email: "ronnachai@chanmr.co.th",
    status: "probation",
  },
  {
    id: 10,
    empCode: "CMR1412",
    fullName: "ทศพล แสงทอง",
    department: "วิศวกรรมซ่อมบำรุง",
    position: "Project Coordinator",
    phone: "081-234-5610",
    email: "thotsaphon@chanmr.co.th",
    status: "active",
  },
  {
    id: 11,
    empCode: "CMR1604",
    fullName: "กัญญาณัฐ ชัยชนะ",
    department: "ฝ่ายขายและการตลาด",
    position: "Marketing Coordinator",
    phone: "081-234-5611",
    email: "kanyanut@chanmr.co.th",
    status: "probation",
  },
  {
    id: 12,
    empCode: "CMR1078",
    fullName: "ณัฐพงษ์ ใจดี",
    department: "ธุรการและจัดซื้อ",
    position: "Admin Officer",
    phone: "081-234-5612",
    email: "nattapong@chanmr.co.th",
    status: "resigned",
  },
];
