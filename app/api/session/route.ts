import { cookieName, identity, roleOf, sameOrigin } from "@/lib/access";
import { NextResponse } from "next/server";

const maxAge = 8 * 60 * 60;
const options = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/" } as const;

export async function POST(request: Request) {
  if (!await sameOrigin()) return NextResponse.json({ code: "origin" }, { status: 403 });
  try {
    const { token } = await request.json();
    const auth = identity();
    if (typeof token !== "string" || !token) {
      return NextResponse.json({ code: "invalid_session" }, { status: 401 });
    }
    const claims = await auth.verifyIdToken(token, true);
    const role = roleOf(claims.role);
    if (!role) return NextResponse.json({ code: "missing_role" }, { status: 403 });
    if (!Number.isFinite(claims.auth_time) || Date.now() / 1000 - claims.auth_time > 300) {
      return NextResponse.json({ code: "reauthenticate" }, { status: 401 });
    }
    const session = await auth.createSessionCookie(token, { expiresIn: maxAge * 1000 });
    const response = NextResponse.json({ role });
    response.cookies.set(cookieName, session, { ...options, maxAge });
    return response;
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : null;
    if (typeof code === "string" && [
      "auth/argument-error", "auth/id-token-expired", "auth/id-token-revoked",
      "auth/invalid-id-token", "auth/user-disabled", "auth/user-not-found"
    ].includes(code)) {
      return NextResponse.json({ code: "invalid_session" }, { status: 401 });
    }
    console.error("Firebase session service failed", typeof code === "string" && /^auth\/[a-z-]+$/.test(code) ? code : "unknown");
    return NextResponse.json({ code: "service_unavailable" }, { status: 503 });
  }
}

export async function DELETE() {
  if (!await sameOrigin()) return NextResponse.json({ code: "origin" }, { status: 403 });
  const response = NextResponse.json({ success: true });
  response.cookies.set(cookieName, "", { ...options, maxAge: 0 });
  return response;
}
