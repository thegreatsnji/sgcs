import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { ActionLink, DashboardPage } from "@/components/dashboards/DashboardKit";
import { PATIENT_GENDER_LABELS } from "@/constants/patients";
import { useAuth } from "@/contexts/AuthContext";
import { Avatar, Button, useToast } from "@/design-system";
import { buildAtendimentoUrl } from "@/features/reception/constants/atendimentoSteps";
import { usePermissions } from "@/hooks/usePermissions";
import { patientsService } from "@/services/patients";
import type { PatientDetail } from "@/types/patient";
import { getApiErrorMessage } from "@/utils/api-error";

import { PatientSubNav } from "./PatientSubNav";

interface PatientProfileShellProps {
  patient: PatientDetail;
  children: ReactNode;
}

export function PatientProfileShell({ patient, children }: PatientProfileShellProps) {
  const { user } = useAuth();
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isNurse = user?.role === "ENFERMEIRO";
  const isHistorical = patient.import_origin === "MIGRACAO_EXCEL_SAUVIDA";
  const needsConfirmation = isHistorical && !patient.dados_verificados;

  const confirmMutation = useMutation({
    mutationFn: () => patientsService.confirmImportedData(patient.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["patient", String(patient.id)] });
      showToast("Dados verificados", "success");
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
  });

  const facts = [
    patient.patient_number,
    patient.age != null ? `${patient.age} anos` : null,
    patient.gender ? PATIENT_GENDER_LABELS[patient.gender] : null,
    patient.phone,
    isHistorical && patient.dados_verificados ? "Dados verificados" : null,
  ].filter(Boolean);

  return (
    <DashboardPage>
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <div className="shrink-0">
            <Avatar name={patient.full_name} src={patient.primary_photo_url ?? undefined} size="lg" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight break-words text-text">{patient.full_name}</h1>
            <p className="mt-1 text-sm text-text-muted tabular-nums">
              {facts.join(" · ")}
              {patient.is_active ? null : (
                <span className="font-medium text-amber-700 dark:text-amber-400"> · Inactivo</span>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission("patients.edit") ? (
            <ActionLink to={`/patients/${patient.id}/edit`}>Editar</ActionLink>
          ) : null}
          {hasPermission("reception.create") && patient.is_active ? (
            <ActionLink
              variant="primary"
              to={
                isNurse
                  ? `/nursing/triage?paciente=${patient.id}`
                  : buildAtendimentoUrl({ passo: 2, paciente: patient.id })
              }
            >
              {isNurse ? "Nova triagem" : "Novo atendimento"}
            </ActionLink>
          ) : null}
        </div>
      </header>

      {needsConfirmation ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100"
          role="status"
        >
          <p>Dados do registo anterior da clínica. Confirme-os com o paciente.</p>
          {hasPermission("patients.edit") ? (
            <Button
              variant="outline"
              disabled={confirmMutation.isPending}
              onClick={() => confirmMutation.mutate()}
            >
              {confirmMutation.isPending ? "A confirmar…" : "Confirmar dados"}
            </Button>
          ) : null}
        </div>
      ) : null}

      <PatientSubNav />
      {children}
    </DashboardPage>
  );
}
