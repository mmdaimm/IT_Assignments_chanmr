/* โหมดมืด/สว่าง: จำค่าที่เลือกไว้ใน localStorage ของ browser (แต่ละเครื่องแยกกัน) */

export const THEME_KEY = "mrm-theme";

/** โหมดที่เลือกไว้ (เปิดครั้งแรก = สว่าง) */
export function loadDarkMode(): boolean {
  try {
    return localStorage.getItem(THEME_KEY) === "dark";
  } catch {
    return false;
  }
}

export function saveDarkMode(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  try {
    localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
  } catch {
    // บันทึกไม่ได้ (เช่น โหมดส่วนตัว) ใช้ได้เฉพาะหน้านี้
  }
}
