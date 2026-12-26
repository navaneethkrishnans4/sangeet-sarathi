import { NextRequest, NextResponse } from "next/server";
import { sessionRole } from "./lib/access";

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === "/admin/login") return NextResponse.next();
  if (path.startsWith("/uploads/")) return new NextResponse(null, { status: 404 });
  const role = await sessionRole();
  if (!role) return NextResponse.redirect(new URL("/admin/login", request.url));
  if (role === "staff" && path !== "/trinityentries/entries") {
    return NextResponse.redirect(new URL("/trinityentries/entries", request.url));
  }
  const response = NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/admin/:path*", "/trinityentries/:path*", "/uploads/payments/:path*"] };
