import { NextResponse, type NextRequest } from "next/server";
import { AUTH_ENABLED } from "@/lib/auth-flag";

// หน้าที่เปิดได้โดยไม่ต้อง log in
// /d = หน้าสแกน QR บนเครื่อง (ยังไม่ log in เห็นแค่ว่าเป็นทรัพย์สินบริษัท)
const PUBLIC_PATHS = ["/login", "/register", "/setup", "/d"];

/**
 * ด่านแรก: ไม่มี cookie log in เลย → ไปหน้า log in ทันที ไม่ต้องรอโหลดหน้า
 * ตรงนี้แค่ดูว่ามี cookie ไม่ได้ตรวจว่าถูกต้อง การตรวจจริงอยู่ที่ API ทุก request
 * (cookie ปลอม/หมดอายุ API จะตอบ 401 แล้วหน้าเว็บพากลับมาหน้า log in เอง)
 */
export function proxy(request: NextRequest) {
  // ปิดระบบ log in อยู่: เปิดได้ทุกหน้า (ต้องตั้งให้ตรงกับ AUTH_ENABLED ของ API)
  if (!AUTH_ENABLED) return NextResponse.next();
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }
  if (!request.cookies.has("sid")) {
    // log in แล้วกลับมาหน้าเดิม
    const login = new URL("/login", request.url);
    if (pathname !== "/") login.searchParams.set("next", pathname);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  // ไม่ตรวจ /api (API ตรวจเอง), ไฟล์ของ Next.js และไฟล์ที่มีนามสกุล (รูป, favicon, tinymce)
  matcher: ["/((?!api|_next/static|_next/image|.*\\..*).*)"],
};
