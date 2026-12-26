import { adminApp, requireRole } from "@/lib/access";
import { getStorage } from "firebase-admin/storage";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

function proof(id: string) {
  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (!bucket) throw new Error("Storage not configured");
  return getStorage(adminApp()).bucket(bucket).file(`private/payments/${id}`);
}

export async function POST(request: Request) {
  const denied = await requireRole("admin", true);
  if (denied) return denied;
  try {
    const { paymentScreenshotBase64, submitterMobile, paymentRefNote } = await request.json();
    const match = typeof paymentScreenshotBase64 === "string" && paymentScreenshotBase64.length <= 7_000_000
      && paymentScreenshotBase64.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+=*)$/);
    if (!match) return NextResponse.json({ error: "Invalid proof" }, { status: 400 });
    const bytes = Buffer.from(match[2], "base64");
    const signature = Buffer.from(match[1] === "png" ? "89504e470d0a1a0a" : "ffd8ff", "hex");
    if (!bytes.subarray(0, signature.length).equals(signature) || bytes.length > 5_000_000) {
      return NextResponse.json({ error: "Invalid proof" }, { status: 400 });
    }
    const id = randomUUID();
    const screenshotUrl = `/api/entries/enroll/proof?id=${id}`;
    await proof(id).save(bytes, { contentType: "application/octet-stream", resumable: false });
    await prisma.auditLog.create({ data: {
      action: "PAYMENT_PROOF", tableName: "Candidate", recordId: submitterMobile || "UNKNOWN",
      newValue: `Ref: ${paymentRefNote || "UPI"}, Screenshot: ${screenshotUrl}`,
      description: "Payment proof uploaded"
    } });
    return NextResponse.json({ success: true, screenshotUrl });
  } catch {
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const denied = await requireRole("admin");
  if (denied) return denied;
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 400 });
  try {
    const [bytes] = await proof(id).download();
    return new Response(new Uint8Array(bytes), { headers: {
      "Cache-Control": "private, no-store", "Content-Type": "application/octet-stream",
      "Content-Disposition": "attachment", "X-Content-Type-Options": "nosniff"
    } });
  } catch {
    return new Response(null, { status: 404 });
  }
}
