import Image from "next/image";

/**
 * โลโก้บริษัท (public/logo) ใช้ที่ sidebar และหน้า log in
 * รูปเป็น jpg พื้นขาว: light mode พื้นหลังขาวอยู่แล้วจึงแสดงเต็มขนาด
 * dark mode วางบนกรอบขาวมุมโค้ง ไม่ให้เป็นกล่องขาวลอย ๆ
 */
export function BrandLogo({ height = 56 }: { height?: number }) {
  return (
    <span className="inline-flex dark:rounded-lg dark:bg-white dark:px-1">
      <Image
        src="/logo/large-1604078873104.jpg"
        alt="Chan MR Group"
        width={179}
        height={90}
        // แสดงทุกหน้า โหลดทันทีไม่ต้องรอ lazy load
        loading="eager"
        style={{ height, width: "auto" }}
      />
    </span>
  );
}
