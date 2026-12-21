import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
    // ค่าเริ่มต้น 10 MB ตัดข้อมูลส่วนเกินทิ้ง ทำให้อัปโหลดรูปอุปกรณ์หลายรูปพร้อมกันไม่ผ่าน
    // (5 รูป รูปละ 5 MB + เผื่อหัวข้อมูล) ขนาดต่อไฟล์ API ตรวจเองอยู่แล้ว
    proxyClientMaxBodySize: "32mb",
  },
  cacheComponents: true,
  // build สำหรับ production (dockerfile.prod) ได้ .next/standalone รันด้วย node server.js
  // ไม่ต้องลง node_modules ทั้งหมดใน image (next dev ไม่ได้รับผล)
  output: "standalone",
  // browser เรียก API ผ่าน /api ของหน้าเว็บเอง (origin เดียวกัน)
  // cookie log in จึงถูกส่งไปกับทุก request อัตโนมัติ และไม่ต้องเปิด API ให้ browser เข้าตรง
  // หมายเหตุ: ค่านี้อ่านตอน start/build ถ้าเปลี่ยน API_URL ต้อง build ใหม่
  async rewrites() {
    const api = process.env.API_URL ?? "http://localhost:4000";
    return [{ source: "/api/:path*", destination: `${api}/:path*` }];
  },
  // ไม่บอกว่าใช้ Next.js (ลดข้อมูลที่ผู้โจมตีใช้เดาช่องโหว่)
  poweredByHeader: false,
  // header ความปลอดภัยของทุกหน้า (รวม /api ที่ส่งต่อไป API)
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // เข้าผ่าน https แล้ว browser จะใช้ https กับเว็บนี้เสมอ 180 วัน (กันถูกหลอกให้ส่งข้อมูลแบบไม่เข้ารหัส)
          // browser ไม่สนใจ header นี้ถ้าเปิดผ่าน http (เช่น http://localhost)
          { key: "Strict-Transport-Security", value: "max-age=15552000" },
          // ห้ามเว็บอื่นฝังหน้าระบบใน iframe (กัน clickjacking หลอกให้กดปุ่ม)
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          // ไม่ให้ browser เดาชนิดไฟล์เอง (เช่น ไฟล์อัปโหลดถูกตีความเป็น HTML)
          { key: "X-Content-Type-Options", value: "nosniff" },
          // ส่ง URL เต็มเฉพาะในเว็บเดียวกัน เว็บอื่นได้แค่ชื่อโดเมน
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // ระบบไม่ใช้กล้อง/ไมค์/ตำแหน่ง ปิดไว้เลย
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
