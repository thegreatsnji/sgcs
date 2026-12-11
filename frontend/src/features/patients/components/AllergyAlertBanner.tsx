import { ALLERGY_SEVERITY_LABELS } from "@/constants/patients";
import type { PatientAllergy } from "@/types/patient";

interface AllergyAlertBannerProps {
  allergies: PatientAllergy[];
}

export function AllergyAlertBanner({ allergies }: AllergyAlertBannerProps) {
  const severe = allergies.filter(
    (item) => item.is_active && (item.severity === "GRAVE" || item.severity === "ANAFILAXIA"),
  );

  if (severe.length === 0) return null;

  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
    >
      <p className="font-semibold">{severe.length === 1 ? "Alergia grave" : "Alergias graves"}</p>
      <p className="mt-0.5">
        {severe.map((item) => `${item.allergen} (${ALLERGY_SEVERITY_LABELS[item.severity].toLowerCase()})`).join(", ")}
      </p>
    </div>
  );
}
