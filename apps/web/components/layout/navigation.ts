
// เมนูด้านซ้ายของทุกหน้า
export type SidebarItem = {
  id: string;
  label: string;
  iconKey: string;
  children?: string[];
  /** แสดงเฉพาะผู้ที่แก้ไขข้อมูลได้ (แผนก IT) เช่น หน้าที่มีแต่การแก้ไข */
  manageOnly?: boolean;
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
      { id: "profile", label: "โปรไฟล์", iconKey: "user" },
      { id: "devices", label: "รายชื่ออุปกรณ์", iconKey: "laptop" },
      { id: "employees", label: "รายชื่อพนักงาน", iconKey: "users" },
      { id: "device-pairing", label: "จับคู่อุปกรณ์", iconKey: "link-2", manageOnly: true },
      { id: "request", label: "ขอเบิกอุปกรณ์", iconKey: "file-plus" },
      { id: "handle-request", label: "จัดการใบเบิกอุปกรณ์", iconKey: "clipboard-check", manageOnly: true },
      { id: "settings", label: "ตั้งค่า", iconKey: "settings", manageOnly: true },
      { id: "activity", label: "บันทึกการใช้งาน", iconKey: "activity", manageOnly: true },
    ],
  },
];
