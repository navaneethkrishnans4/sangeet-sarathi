import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";

export const adminApp = () => getApps()[0] ?? initializeApp();
export const identity = () => getAuth(adminApp());
export const cookieName = "__session";
export type Role = "staff" | "admin";

export function roleOf(value: unknown): Role | null {
  return value === "admin" || value === "staff" ? value : null;
}

export async function sessionRole() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return null;
  try {
    const claims = await identity().verifySessionCookie(token, true);
    return roleOf(claims.role);
  } catch {
    return null;
  }
}

export async function sameOrigin() {
  const h = await headers();
  const origin = h.get("origin");
  const protocol = process.env.NODE_ENV === "production" ? "https" : "http";
  return origin === (process.env.APP_ORIGIN || `${protocol}://${h.get("host")}`);
}

export async function requireRole(required: Role, write = false) {
  const role = await sessionRole();
  if (!role) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  if ((required === "admin" && role !== "admin") || (write && !await sameOrigin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
}
