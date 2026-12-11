import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useParams } from "react-router-dom";

import { DashboardPage, Panel, PanelNote, RowsSkeleton } from "@/components/dashboards/DashboardKit";
import { Button, ErrorState, Modal, Table, useToast } from "@/design-system";
import { AllergyFormModal } from "@/features/patients/components/AllergyFormModal";
import { AllergyAlertBanner } from "@/features/patients/components/AllergyAlertBanner";
import { ChronicDiseaseFormModal } from "@/features/patients/components/ChronicDiseaseFormModal";
import { ObservationFormModal } from "@/features/patients/components/ObservationFormModal";
import { Records } from "@/features/patients/components/Records";
import { PatientProfileShell } from "@/features/patients/components/PatientProfileShell";
import {
  ALLERGY_SEVERITY_LABELS,
  CHRONIC_DISEASE_STATUS_LABELS,
  OBSERVATION_TYPE_LABELS,
} from "@/constants/patients";
import { usePermissions } from "@/hooks/usePermissions";
import type { AllergyFormData, ChronicDiseaseFormData, ObservationFormData } from "@/schemas/patientSchema";
import { patientsService } from "@/services/patients";
import type { PatientAllergy, PatientChronicDisease, PatientObservation } from "@/types/patient";
import { getApiErrorMessage } from "@/utils/api-error";
import { formatDisplayDate } from "@/utils/date";

export function PatientClinicalPage() {
  const { id } = useParams();
  const patientId = Number(id);
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { hasPermission } = usePermissions();

  const [allergyModal, setAllergyModal] = useState<PatientAllergy | null | "new">(null);
  const [diseaseModal, setDiseaseModal] = useState<PatientChronicDisease | null | "new">(null);
  const [observationModal, setObservationModal] = useState<PatientObservation | null | "new">(null);

  const [allergyToRemove, setAllergyToRemove] = useState<PatientAllergy | null>(null);

  const { data: patient, isError: patientFailed, refetch: refetchPatient } = useQuery({
    queryKey: ["patient", id],
    queryFn: () => patientsService.get(patientId),
  });

  const allergies = useQuery({
    queryKey: ["patient-allergies", id],
    queryFn: () => patientsService.listAllergies(patientId),
  });

  const diseases = useQuery({
    queryKey: ["patient-chronic-diseases", id],
    queryFn: () => patientsService.listChronicDiseases(patientId),
  });

  const observations = useQuery({
    queryKey: ["patient-observations", id],
    queryFn: () => patientsService.listObservations(patientId),
  });

  const invalidateClinical = () => {
    void queryClient.invalidateQueries({ queryKey: ["patient-allergies", id] });
    void queryClient.invalidateQueries({ queryKey: ["patient-chronic-diseases", id] });
    void queryClient.invalidateQueries({ queryKey: ["patient-observations", id] });
    void queryClient.invalidateQueries({ queryKey: ["patient", id] });
    void queryClient.invalidateQueries({ queryKey: ["patient-history", id] });
  };

  const allergyMutation = useMutation({
    mutationFn: (payload: AllergyFormData) => {
      const body = {
        ...payload,
        reaction: payload.reaction || null,
        diagnosed_at: payload.diagnosed_at || null,
        notes: payload.notes || null,
      };
      if (allergyModal && allergyModal !== "new") {
        return patientsService.updateAllergy(patientId, allergyModal.id, body);
      }
      return patientsService.createAllergy(patientId, body);
    },
    onSuccess: () => {
      showToast("Alergia guardada com sucesso.", "success");
      setAllergyModal(null);
      invalidateClinical();
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
  });

  const diseaseMutation = useMutation({
    mutationFn: (payload: ChronicDiseaseFormData) => {
      const body = {
        ...payload,
        icd_code: payload.icd_code || null,
        diagnosed_at: payload.diagnosed_at || null,
        notes: payload.notes || null,
      };
      if (diseaseModal && diseaseModal !== "new") {
        return patientsService.updateChronicDisease(patientId, diseaseModal.id, body);
      }
      return patientsService.createChronicDisease(patientId, body);
    },
    onSuccess: () => {
      showToast("Doença crónica guardada com sucesso.", "success");
      setDiseaseModal(null);
      invalidateClinical();
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
  });

  const observationMutation = useMutation({
    mutationFn: (payload: ObservationFormData) => {
      if (observationModal && observationModal !== "new") {
        return patientsService.updateObservation(patientId, observationModal.id, payload);
      }
      return patientsService.createObservation(patientId, payload);
    },
    onSuccess: () => {
      showToast("Observação guardada com sucesso.", "success");
      setObservationModal(null);
      invalidateClinical();
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
  });

  const deleteAllergy = useMutation({
    mutationFn: (allergyId: number) => patientsService.deleteAllergy(patientId, allergyId),
    onSuccess: () => {
      showToast("Alergia removida.", "success");
      setAllergyToRemove(null);
      invalidateClinical();
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
  });

  if (!patient) {
    return patientFailed ? (
      <ErrorState message="Não foi possível carregar o paciente." onRetry={() => void refetchPatient()} />
    ) : (
      <DashboardPage>
        <Panel title="A carregar a ficha clínica…">
          <RowsSkeleton />
        </Panel>
      </DashboardPage>
    );
  }

  const canEdit = hasPermission("appointments.clinical");
  // O servidor devolve listas vazias a quem não pode ler: não confundir com «sem registos».
  const canRead = canEdit || hasPermission("appointments.clinical_read");

  return (
    <PatientProfileShell patient={patient}>
      <AllergyAlertBanner allergies={allergies.data?.results ?? []} />

      <Panel
        title="Alergias"
        action={
          canEdit ? (
            <Button size="sm" onClick={() => setAllergyModal("new")}>
              Registar alergia
            </Button>
          ) : null
        }
      >
        <Records query={allergies} failure="Não foi possível carregar as alergias.">
          {(rows) => (
            <Table<PatientAllergy>
              flush
              emptyMessage="Nenhuma alergia registada."
              getRowKey={(row) => row.id}
              data={rows}
              columns={[
                {
                  key: "allergen",
                  header: "Alergénio",
                  render: (row) => <span className="font-medium">{row.allergen}</span>,
                },
                {
                  key: "severity",
                  header: "Severidade",
                  render: (row) => (
                    <span
                      className={
                        row.severity === "GRAVE" || row.severity === "ANAFILAXIA"
                          ? "font-semibold text-red-700 dark:text-red-400"
                          : ""
                      }
                    >
                      {ALLERGY_SEVERITY_LABELS[row.severity]}
                    </span>
                  ),
                },
                { key: "reaction", header: "Reacção", render: (row) => row.reaction || "—" },
                {
                  key: "diagnosed_at",
                  header: "Diagnosticada em",
                  render: (row) => formatDisplayDate(row.diagnosed_at),
                },
                ...(canEdit
                  ? [
                      {
                        key: "actions",
                        header: "Acções",
                        render: (row: PatientAllergy) => (
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline" onClick={() => setAllergyModal(row)}>
                              Editar
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setAllergyToRemove(row)}>
                              Remover
                            </Button>
                          </div>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          )}
        </Records>
      </Panel>

      <Panel
        title="Doenças crónicas"
        action={
          canEdit ? (
            <Button size="sm" onClick={() => setDiseaseModal("new")}>
              Registar doença
            </Button>
          ) : null
        }
      >
        {canRead ? (
          <Records query={diseases} failure="Não foi possível carregar as doenças crónicas.">
            {(rows) => (
              <Table<PatientChronicDisease>
                flush
                emptyMessage="Nenhuma doença crónica registada."
                getRowKey={(row) => row.id}
                data={rows}
                columns={[
                  {
                    key: "disease_name",
                    header: "Doença",
                    render: (row) => <span className="font-medium">{row.disease_name}</span>,
                  },
                  { key: "icd_code", header: "CID", render: (row) => row.icd_code || "—" },
                  {
                    key: "status",
                    header: "Estado",
                    render: (row) => CHRONIC_DISEASE_STATUS_LABELS[row.status],
                  },
                  {
                    key: "diagnosed_at",
                    header: "Diagnosticada em",
                    render: (row) => formatDisplayDate(row.diagnosed_at),
                  },
                  ...(canEdit
                    ? [
                        {
                          key: "actions",
                          header: "Acções",
                          render: (row: PatientChronicDisease) => (
                            <Button size="sm" variant="outline" onClick={() => setDiseaseModal(row)}>
                              Editar
                            </Button>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            )}
          </Records>
        ) : (
          <PanelNote>Reservado à equipa clínica.</PanelNote>
        )}
      </Panel>

      <Panel
        title="Observações"
        description={canRead ? undefined : "Só as administrativas; as restantes são reservadas à equipa clínica."}
        action={
          canEdit ? (
            <Button size="sm" onClick={() => setObservationModal("new")}>
              Nova observação
            </Button>
          ) : null
        }
      >
        <Records query={observations} failure="Não foi possível carregar as observações.">
          {(rows) =>
            rows.length === 0 ? (
              <PanelNote>Nenhuma observação registada.</PanelNote>
            ) : (
              <ul className="divide-y divide-border px-5">
                {rows.map((observation) => (
                  <li key={observation.id} className="flex items-start justify-between gap-4 py-4">
                    <div className="min-w-0 text-sm">
                      <p className="text-text-muted">
                        {OBSERVATION_TYPE_LABELS[observation.observation_type]}
                        {observation.is_pinned ? (
                          <span className="font-medium text-text"> · Fixada</span>
                        ) : null}
                        {observation.created_by?.full_name ? ` · ${observation.created_by.full_name}` : ""}
                      </p>
                      <p className="mt-1 break-words whitespace-pre-line text-text">{observation.content}</p>
                    </div>
                    {canEdit ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="shrink-0"
                        onClick={() => setObservationModal(observation)}
                      >
                        Editar
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )
          }
        </Records>
      </Panel>

      <Modal
        open={allergyToRemove !== null}
        title="Remover alergia"
        description={`Remover a alergia a ${allergyToRemove?.allergen} da ficha de ${patient.full_name}? Deixa de aparecer nos avisos a toda a equipa.`}
        confirmLabel={deleteAllergy.isPending ? "A remover…" : "Remover alergia"}
        confirmVariant="danger"
        confirmDisabled={deleteAllergy.isPending}
        onConfirm={() => allergyToRemove && deleteAllergy.mutate(allergyToRemove.id)}
        onClose={() => setAllergyToRemove(null)}
      />
      <AllergyFormModal
        open={allergyModal !== null}
        initial={allergyModal && allergyModal !== "new" ? allergyModal : null}
        isSubmitting={allergyMutation.isPending}
        onClose={() => setAllergyModal(null)}
        onSubmit={(data) => allergyMutation.mutate(data)}
      />
      <ChronicDiseaseFormModal
        open={diseaseModal !== null}
        initial={diseaseModal && diseaseModal !== "new" ? diseaseModal : null}
        isSubmitting={diseaseMutation.isPending}
        onClose={() => setDiseaseModal(null)}
        onSubmit={(data) => diseaseMutation.mutate(data)}
      />
      <ObservationFormModal
        open={observationModal !== null}
        initial={observationModal && observationModal !== "new" ? observationModal : null}
        isSubmitting={observationMutation.isPending}
        onClose={() => setObservationModal(null)}
        onSubmit={(data) => observationMutation.mutate(data)}
      />
    </PatientProfileShell>
  );
}
