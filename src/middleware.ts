import { NextRequest, NextResponse } from "next/server";

const PATIENT_ROUTES = ["/visits", "/timeline", "/reminders", "/share", "/me", "/family", "/emergency", "/summary"];
const NO_STORE_PREFIXES = [...PATIENT_ROUTES, "/doctor", "/p", "/api/export"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PATIENT_ROUTES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const hasCookie = Boolean(req.cookies.get("ik_session")?.value);
    if (!hasCookie) {
      return NextResponse.redirect(new URL("/login", req.url));
    }
  }

  const res = NextResponse.next();
  if (NO_STORE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    res.headers.set("Cache-Control", "no-store, max-age=0");
  }
  return res;
}

export const config = {
  matcher: [
    "/visits/:path*",
    "/timeline/:path*",
    "/reminders/:path*",
    "/share/:path*",
    "/me/:path*",
    "/family/:path*",
    "/emergency/:path*",
    "/summary/:path*",
    "/doctor/:path*",
    "/p/:path*",
    "/api/export",
  ],
};
