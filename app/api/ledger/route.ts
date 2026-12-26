import { requireRole } from "@/lib/access";
import { NextResponse } from "next/server";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const connectionString = process.env.DATABASE_URL;
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

export async function GET() {
  const denied = await requireRole("admin");
  if (denied) return denied;
  try {
    const teachers = await prisma.teacherAcademy.findMany({
      include: {
        candidates: {
          where: { status: "Active" },
          select: {
            id: true,
            firstName: true,
            lastName: true
          }
        },
        transactions: true
      },
      orderBy: { name: "asc" }
    });

    const ledger = teachers.map((teacher) => {
      const candidateCount = teacher.candidates.length;
      const amountPaid = teacher.transactions.reduce((sum, tx) => sum + tx.amount, 0);
      const studentNames = teacher.candidates.map(c => `${c.firstName} ${c.lastName || ""}`.trim());

      return {
        id: teacher.id,
        teacherName: teacher.teacherName || teacher.name,
        academyName: teacher.schoolName || "No Academy Name",
        candidateCount,
        amountPaid,
        studentNames
      };
    });

    return NextResponse.json({ success: true, ledger });
  } catch (error: any) {
    console.error("Ledger API error:");
    return NextResponse.json({ success: false, error: "Request failed" }, { status: 500 });
  }
}
