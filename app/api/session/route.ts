import { cookieName, identity, roleOf, sameOrigin } from "@/lib/access";
import { NextResponse } from "next/server";

const maxAge = 8 * 60 * 60;
const options = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/" } as const;

export async function POST(request: Request) {
  if (!await sameOrigin()) return new Response(null, { status: 403 });
  try {
    const { token } = await request.json();
    const auth = identity();
    const claims = await auth.verifyIdToken(token, true);
    const role = roleOf(claims.role);
    if (!role || !Number.isFinite(claims.auth_time) || Date.now() / 1000 - claims.auth_time > 300) {
      return new Response(null, { status: 403 });
    }
    const session = await auth.createSessionCookie(token, { expiresIn: maxAge * 1000 });
    const response = NextResponse.json({ role });
    response.cookies.set(cookieName, session, { ...options, maxAge });
    return response;
  } catch {
    return new Response(null, { status: 401 });
  }
}

export async function DELETE() {
  if (!await sameOrigin()) return new Response(null, { status: 403 });
  const response = NextResponse.json({ success: true });
  response.cookies.set(cookieName, "", { ...options, maxAge: 0 });
  return response;
}
