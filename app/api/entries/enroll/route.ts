import { NextResponse } from "next/server";
import { sameOrigin } from "@/lib/access";
import crypto from "crypto";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import {
  appendCandidatesToGoogleSheet,
  toTitleCase,
  toSchoolTitleCase,
  validateDob,
  MUSIC_MASTER_SHEET_ID,
  ROCK_POP_MASTER_SHEET_ID,
  CandidateSheetRow
} from "@/lib/googleSheets";

export const maxDuration = 120;

const connectionString = process.env.DATABASE_URL;
const pool = new Pool({
  connectionString,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

import { getFeeForGrade, GRADES_WITH_FEES } from "@/lib/fees";

function generateUuid(name: string): string {
  const hash = crypto.createHash("sha1").update(name).digest("hex");
  return [
    hash.substring(0, 8),
    hash.substring(8, 12),
    "5" + hash.substring(13, 16),
    ((parseInt(hash.substring(16, 18), 16) & 0x3f) | 0x80).toString(16) + hash.substring(18, 20),
    hash.substring(20, 32)
  ].join("-");
}

async function resolveTeacher(
  teacherName?: string | null,
  schoolName?: string | null,
  email?: string | null
): Promise<{ teacherId: string; displayName: string }> {
  const conditions: any[] = [];
  if (email && email.includes("@")) {
    conditions.push({ primary_email: { equals: email.trim(), mode: "insensitive" } });
  }
  if (teacherName && teacherName.trim()) {
    const t = teacherName.trim();
    conditions.push({ teacherName: { contains: t, mode: "insensitive" } });
    conditions.push({ name: { contains: t, mode: "insensitive" } });
    conditions.push({ aliases: { some: { alias: { contains: t, mode: "insensitive" } } } });
  }
  if (schoolName && schoolName.trim()) {
    const s = schoolName.trim();
    conditions.push({ schoolName: { contains: s, mode: "insensitive" } });
    conditions.push({ name: { contains: s, mode: "insensitive" } });
  }

  if (conditions.length > 0) {
    const existing = await prisma.teacherAcademy.findFirst({
      where: { OR: conditions }
    });
    if (existing) {
      return { teacherId: existing.id, displayName: existing.teacherName || existing.name };
    }
  }

  const primaryName = toTitleCase(teacherName?.trim() || schoolName?.trim() || "Teacher");
  const uniqueKey = email?.trim() ? `EMAIL:${email.trim().toLowerCase()}` : `NAME:${primaryName.toLowerCase()}`;
  const newId = generateUuid(uniqueKey);

  const teacher = await prisma.teacherAcademy.upsert({
    where: { uniqueKey },
    update: {},
    create: {
      id: newId,
      uniqueKey,
      name: primaryName,
      teacherName: teacherName?.trim() ? toTitleCase(teacherName.trim()) : null,
      schoolName: schoolName?.trim() ? toTitleCase(schoolName.trim()) : null,
      primary_email: email?.trim() || null
    }
  });

  return { teacherId: teacher.id, displayName: teacher.teacherName || teacher.name };
}

export async function POST(req: Request) {
  if (!await sameOrigin()) return new Response(null, { status: 403 });
  try {
    const body = await req.json();
    const {
      teacherName,
      defaultTeacherName,
      schoolName,
      defaultSchoolName,
      submitterName,
      submitterMobile,
      submitterEmail,
      candidates,
      sessionMonth
    } = body;

    if (!submitterEmail || !submitterEmail.trim() || !submitterEmail.includes("@")) {
      return NextResponse.json({ success: false, error: "Valid Submitter Email Address is required." }, { status: 400 });
    }

    if (!submitterName || !submitterName.trim()) {
      return NextResponse.json({ success: false, error: "Submitter / Applicant name is required." }, { status: 400 });
    }

    if (!submitterMobile || !submitterMobile.trim()) {
      return NextResponse.json({ success: false, error: "Submitter mobile number is required." }, { status: 400 });
    }

    const effTeacher = (teacherName || defaultTeacherName || "").trim();
    if (!effTeacher) {
      return NextResponse.json({ success: false, error: "Teacher Name is required in contact details." }, { status: 400 });
    }

    if (!candidates || !Array.isArray(candidates) || candidates.length === 0) {
      return NextResponse.json({ success: false, error: "Please add at least one candidate." }, { status: 400 });
    }

    if (body.paymentScreenshotBase64 || candidates.length > 100 ||
        candidates.some(c => !GRADES_WITH_FEES.some(item => item.grade === c?.grade))) {
      return NextResponse.json({ success: false, error: "Invalid enrollment details" }, { status: 400 });
    }

    const effSchool = (schoolName || defaultSchoolName || "").trim();
    const targetMonth = sessionMonth || "December";
    const cleanSubName = toTitleCase(submitterName.trim());
    const cleanSubEmail = submitterEmail.trim();
    const cleanSubMobile = (submitterMobile || "").trim();

    // 2. Process Candidates
    let totalFee = 0;
    const processedCandidates: Array<CandidateSheetRow & { id: string; suite: string; teacherId: string }> = [];

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const rawFirst = (c.firstName || "").trim();
      const rawLast = (c.lastName || "").trim();

      if (!rawFirst) {
        return NextResponse.json({ success: false, error: `Candidate #${i + 1} first name is required.` }, { status: 400 });
      }

      const firstName = toTitleCase(rawFirst);
      const lastName = toTitleCase(rawLast);
      
      const dobValidation = validateDob(c.dob);
      if (!dobValidation.valid) {
        return NextResponse.json({ success: false, error: `Candidate #${i + 1} (${firstName} ${lastName}): ${dobValidation.error}` }, { status: 400 });
      }
      const dob = dobValidation.formatted!;
      const gender = (c.gender || "M").trim().toUpperCase().startsWith("F") ? "F" : "M";

      const candTeacher = toTitleCase((c.teacherName || "").trim() || effTeacher);
      const candSchool = c.schoolName !== undefined
        ? ((c.schoolName || "").trim() ? toSchoolTitleCase(c.schoolName.trim()) : "")
        : toSchoolTitleCase(effSchool);

      const normGrade = c.grade;
      const fee = getFeeForGrade(normGrade);
      totalFee += fee;

      // Determine Exam Suite and Instrument:
      // Classical & Jazz uses "Drum Kit"
      // Rock & Pop uses "Drums"
      const requestedSuite = (c.examSuite || "").trim().toLowerCase();
      const rawInst = (c.instrument || "").trim();
      const instLower = rawInst.toLowerCase();

      let isRP = false;
      let instrument = toTitleCase(rawInst || "Electronic Keyboard");

      if (requestedSuite.includes("rock") || requestedSuite.includes("pop") || requestedSuite.includes("r&p")) {
        isRP = true;
        if (instLower.includes("drum")) {
          instrument = "Drums";
        }
      } else {
        // Classical & Jazz
        isRP = false;
        if (instLower.includes("drum")) {
          instrument = "Drum Kit";
        }
      }

      const examType = isRP ? "Rock & Pop" : "Classical & Jazz";
      const candPathway = !isRP && c.pathway ? c.pathway : (!isRP ? "Technical Work Pathway" : undefined);

      const { teacherId } = await resolveTeacher(candTeacher, candSchool, cleanSubEmail);

      const candDeterministicId = generateUuid(
        `${firstName}-${lastName}-${examType}-${normGrade}-${instrument}`.toLowerCase().trim()
      );

      // Upsert into Database
      await prisma.candidate.upsert({
        where: { id: candDeterministicId },
        update: {},
        create: {
          id: candDeterministicId,
          firstName,
          lastName,
          examType,
          grade: normGrade,
          instrument,
          expectedFee: fee,
          paymentStatus: "Pending",
          status: "Active",
          teacherId,
          sessionMonth: targetMonth,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      });

      // Audit Log
      await prisma.auditLog.create({
        data: {
          action: "UPSERT",
          tableName: "Candidate",
          recordId: candDeterministicId,
          newValue: `Fee: ₹${fee}, Teacher: ${candTeacher} (${teacherId}), Month: ${targetMonth}, Submitter: ${cleanSubName} (${cleanSubMobile})`,
          description: `Custom Form Enrollment: ${firstName} ${lastName} (${normGrade} ${instrument})`
        }
      }).catch(err => console.warn("AuditLog warning:"));

      processedCandidates.push({
        id: candDeterministicId,
        firstName,
        lastName,
        dob,
        gender,
        grade: normGrade,
        instrument,
        examType,
        pathway: candPathway,
        suite: examType,
        fee,
        email: cleanSubEmail,
        submitterName: cleanSubName,
        submitterEmail: cleanSubEmail,
        schoolName: candSchool,
        teacherId
      });
    }

    // 3. Write directly to Master Google Sheets with Yellow Highlight!
    const musicCands = processedCandidates.filter(c => c.examType !== "Rock & Pop");
    const rpCands = processedCandidates.filter(c => c.examType === "Rock & Pop");

    let musicAppended = 0;
    let rpAppended = 0;

    if (musicCands.length > 0) {
      const res = await appendCandidatesToGoogleSheet({
        candidates: musicCands,
        targetSheetId: MUSIC_MASTER_SHEET_ID,
        highlightYellow: true,
        submitterName: cleanSubName,
        submitterEmail: cleanSubEmail,
        schoolName: ""
      });
      if (res.success) musicAppended = res.rowsAppended;
    }

    if (rpCands.length > 0) {
      const res = await appendCandidatesToGoogleSheet({
        candidates: rpCands,
        targetSheetId: ROCK_POP_MASTER_SHEET_ID,
        highlightYellow: true,
        submitterName: cleanSubName,
        submitterEmail: cleanSubEmail,
        schoolName: ""
      });
      if (res.success) rpAppended = res.rowsAppended;
    }

    return NextResponse.json({
      success: true,
      summary: { totalCandidates: processedCandidates.length, totalFee, musicAppended, rpAppended }
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error: any) {
    console.error("API Error in /api/entries/enroll:");
    return NextResponse.json({ success: false, error: "Request failed"}, { status: 500 });
  }
}

