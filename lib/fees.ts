import fees from "./exam-fees.json";

export const GRADES_WITH_FEES = Object.entries(fees).map(([grade, fee]) => ({ grade, fee }));
export const defaultFee = fees["Grade 1"];

export function getFeeForGrade(grade: string): number {
  if (!grade) return 0;
  const clean = normalizeGrade(grade).toLowerCase();
  if (clean === "in" || clean === "initial") return fees.Initial;
  const match = clean.match(/^(?:grade\s*)?([1-8])$/);
  return match ? fees[`Grade ${match[1]}` as keyof typeof fees] : 0;
}

export function normalizeGrade(grade: string): string {
  if (!grade) return "Grade 1";
  const clean = grade.toLowerCase().trim();
  if (/\binit(?:ial)?\b/.test(clean) || clean === "in") return "Initial";

  const match = clean.match(/\b(?:grade|geade)?\s*([1-8])(?:st|nd|rd|th)?\b/i) ||
                clean.match(/\b([1-8])(?:st|nd|rd|th)?\s*(?:grade|geade)?\b/i);
  if (match) {
    return `Grade ${match[1]}`;
  }

  if (/\b(one|first)\b/i.test(clean)) return "Grade 1";
  if (/\b(two|second)\b/i.test(clean)) return "Grade 2";
  if (/\b(three|third)\b/i.test(clean)) return "Grade 3";
  if (/\b(four|fourth)\b/i.test(clean)) return "Grade 4";
  if (/\b(five|fifth)\b/i.test(clean)) return "Grade 5";
  if (/\b(six|sixth)\b/i.test(clean)) return "Grade 6";
  if (/\b(seven|seventh)\b/i.test(clean)) return "Grade 7";
  if (/\b(eight|eighth)\b/i.test(clean)) return "Grade 8";

  return grade.trim();
}
