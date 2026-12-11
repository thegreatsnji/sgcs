import { useQuery } from "@tanstack/react-query";

import { TextLink } from "@/components/dashboards/DashboardKit";
import { patientsService } from "@/services/patients";

/** Aviso de que uma lista geral está limitada a um só paciente. */
export function PatientScopeNotice({
  patientId,
  allTo,
  allLabel = "Ver todos os pacientes",
}: {
  patientId: number;
  allTo: string;
  allLabel?: string;
}) {
  const { data: patient } = useQuery({
    queryKey: ["patient", String(patientId)],
    queryFn: () => patientsService.get(patientId),
  });

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-xl border border-border bg-surface px-5 py-4"
    >
      <p className="text-sm text-text">
        Só registos de{" "}
        <strong className="font-semibold">
          {patient ? `${patient.full_name} · ${patient.patient_number}` : "um paciente"}
        </strong>
      </p>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <TextLink to={`/patients/${patientId}`}>Voltar à ficha</TextLink>
        <TextLink to={allTo}>{allLabel}</TextLink>
      </div>
    </div>
  );
}
