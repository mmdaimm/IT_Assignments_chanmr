// เมนูด้านซ้ายของทุกหน้า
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
      { id: "profile", label: "โปรไฟล์", iconKey: "profile"},
      { id: "devices", label: "รายชื่ออุปกรณ์", iconKey: "laptop" },
      { id: "employees", label: "รายชื่อพนักงาน", iconKey: "users" },
      { id: "device-pairing", label: "จับคู่อุปกรณ์", iconKey: "link-2" },
      { id: "settings", label: "ตั้งค่า", iconKey: "settings" },
    ],
  },
];
