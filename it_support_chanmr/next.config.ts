import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // browser เรียก API ผ่าน /api ของหน้าเว็บเอง (origin เดียวกัน)
  // cookie log in จึงถูกส่งไปกับทุก request อัตโนมัติ และไม่ต้องเปิด API ให้ browser เข้าตรง
  // หมายเหตุ: ค่านี้อ่านตอน start/build ถ้าเปลี่ยน API_URL ต้อง build ใหม่
  async rewrites() {
    const api = process.env.API_URL ?? "http://localhost:4000";
    return [{ source: "/api/:path*", destination: `${api}/:path*` }];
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
