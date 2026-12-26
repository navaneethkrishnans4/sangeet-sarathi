import { requireRole } from "@/lib/access";
import { NextResponse } from 'next/server';
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { GoogleGenerativeAI } from '@google/generative-ai';

const connectionString = process.env.DATABASE_URL;
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

export async function POST(req: Request) {
  const denied = await requireRole("admin", true);
  if (denied) return denied;
  try {
    const { message } = await req.json();

    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const groups = await prisma.candidate.groupBy({
      by: ["grade", "paymentStatus"],
      _count: true,
      _sum: { expectedFee: true }
    });
    const data = groups.map(({ grade, paymentStatus, _count, _sum }) => ({
      grade, paymentStatus, candidates: _count, expectedFees: _sum.expectedFee
    }));
    const model = genAI.getGenerativeModel({
      model: "gemini-3.6-flash",
      systemInstruction: "Answer only from the supplied enrollment totals by grade and payment status. Fees are INR."
    });
    const answer = await model.generateContent(JSON.stringify({ message, data }));
    return NextResponse.json({ message: answer.response.text(), data });
  } catch {
    return NextResponse.json({ error: "Unable to answer this question" }, { status: 500 });
  }
}
