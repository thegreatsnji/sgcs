import { getAgeFromDisplayDate } from "@/utils/date";

export type AgeGroup = "" | "child" | "adult" | "senior";

export const AGE_GROUP_LABELS: Record<Exclude<AgeGroup, "">, string> = {
  child: "0–17 anos",
  adult: "18–64 anos",
  senior: "65+ anos",
};

export function getPatientAge(birthDate?: string | null): number | null {
  if (!birthDate) return null;
  return getAgeFromDisplayDate(birthDate);
}

/** Data em que faz hoje `years` anos que alguém nasceu, com `days` de diferença (AAAA-MM-DD). */
function birthDateYearsAgo(years: number, days = 0): string {
  const now = new Date();
  const date = new Date(now.getFullYear() - years, now.getMonth(), now.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Faixa etária como limites de data de nascimento, para filtrar no servidor. */
export function ageGroupToBirthDates(group: AgeGroup): {
  birth_date_after?: string;
  birth_date_before?: string;
} {
  if (group === "child") return { birth_date_after: birthDateYearsAgo(18, 1) };
  if (group === "adult") {
    return { birth_date_after: birthDateYearsAgo(65, 1), birth_date_before: birthDateYearsAgo(18) };
  }
  if (group === "senior") return { birth_date_before: birthDateYearsAgo(65) };
  return {};
}
