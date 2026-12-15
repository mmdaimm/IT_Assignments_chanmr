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