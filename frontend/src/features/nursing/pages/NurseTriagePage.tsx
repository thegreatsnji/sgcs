import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";

import {
  ActionLink,
  DashboardHeader,
  Panel,
  PanelNote,
  RowsSkeleton,
} from "@/components/dashboards/DashboardKit";
import { TriageCheckInWizard } from "@/features/reception/components/TriageCheckInWizard";
import { patientsService } from "@/services/patients";

export function NurseTriagePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const patientId = Number(searchParams.get("paciente")) || null;

  const patient = useQuery({
    queryKey: ["patient", patientId],
    queryFn: () => patientsService.get(patientId!),
    enabled: patientId != null,
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <DashboardHeader
        title="Triagem"
        subtitle="Após concluir, o utente entra na fila. A Receção trata do pagamento e do encaminhamento."
        actions={<ActionLink to="/dashboard/nurse">Voltar ao painel</ActionLink>}
      />

      {patientId != null && patient.isPending ? (
        <Panel title="A carregar a ficha do utente…">
          <RowsSkeleton />
        </Panel>
      ) : (
        <>
          {patientId != null && !patient.data ? (
            <Panel title="Ficha do utente indisponível">
              <PanelNote>
                Não foi possível abrir a ficha deste utente. Pesquise-o abaixo para iniciar a triagem.
              </PanelNote>
            </Panel>
          ) : null}
          <TriageCheckInWizard
            key={patientId ?? "pesquisa"}
            initialPatientSummary={
              patient.data
                ? {
                    id: patient.data.id,
                    full_name: patient.data.full_name,
                    patient_number: patient.data.patient_number,
                    phone: patient.data.phone ?? null,
                    birth_date: patient.data.birth_date ?? null,
                  }
                : null
            }
            nursingMode
            // Veio da lista de espera: volta ao painel, onde está o próximo utente.
            onCheckInSuccess={patientId != null ? () => void navigate("/dashboard/nurse") : undefined}
          />
        </>
      )}
    </div>
  );
}
