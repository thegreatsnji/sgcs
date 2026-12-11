import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useParams } from "react-router-dom";

import { DashboardPage, Panel, RowsSkeleton } from "@/components/dashboards/DashboardKit";
import { Button, ErrorState, Modal, Table, useToast } from "@/design-system";
import { DocumentUploadModal } from "@/features/patients/components/DocumentUploadModal";
import { Records } from "@/features/patients/components/Records";
import { PatientProfileShell } from "@/features/patients/components/PatientProfileShell";
import { PATIENT_DOCUMENT_TYPE_LABELS } from "@/constants/patients";
import { usePermissions } from "@/hooks/usePermissions";
import type { DocumentUploadFormData } from "@/schemas/patientSchema";
import { patientsService } from "@/services/patients";
import type { PatientDocument } from "@/types/patient";
import { getApiErrorMessage } from "@/utils/api-error";
import { displayDateToApi, formatDisplayDate } from "@/utils/date";

/** A data de validade já passou (o próprio dia ainda conta como válido). */
function isExpired(expiresAt?: string | null): boolean {
  if (!expiresAt) return false;
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return displayDateToApi(formatDisplayDate(expiresAt)) < today;
}

export function PatientDocumentsPage() {
  const { id } = useParams();
  const patientId = Number(id);
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { hasPermission } = usePermissions();
  const [uploadOpen, setUploadOpen] = useState(false);

  const [documentToRemove, setDocumentToRemove] = useState<PatientDocument | null>(null);

  const { data: patient, isError: patientFailed, refetch: refetchPatient } = useQuery({
    queryKey: ["patient", id],
    queryFn: () => patientsService.get(patientId),
  });

  const documents = useQuery({
    queryKey: ["patient-documents", id],
    queryFn: () => patientsService.listDocuments(patientId),
  });

  const { data: photos } = useQuery({
    queryKey: ["patient-photos", id],
    queryFn: () => patientsService.listPhotos(patientId),
  });

  const uploadMutation = useMutation({
    mutationFn: (formData: DocumentUploadFormData) => {
      const data = new FormData();
      const file = formData.file instanceof FileList ? formData.file[0] : formData.file;
      if (file) data.append("file", file);
      data.append("document_type", formData.document_type);
      data.append("title", formData.title);
      if (formData.document_number) data.append("document_number", formData.document_number);
      if (formData.description) data.append("description", formData.description);
      if (formData.issued_at) data.append("issued_at", formData.issued_at);
      if (formData.expires_at) data.append("expires_at", formData.expires_at);
      return patientsService.uploadDocument(patientId, data);
    },
    onSuccess: () => {
      showToast("Documento carregado com sucesso.", "success");
      setUploadOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["patient-documents", id] });
      void queryClient.invalidateQueries({ queryKey: ["patient-history", id] });
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
  });

  const deleteMutation = useMutation({
    mutationFn: (documentId: number) => patientsService.deleteDocument(patientId, documentId),
    onSuccess: () => {
      showToast("Documento removido.", "success");
      setDocumentToRemove(null);
      void queryClient.invalidateQueries({ queryKey: ["patient-documents", id] });
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
  });

  if (!patient) {
    return patientFailed ? (
      <ErrorState message="Não foi possível carregar o paciente." onRetry={() => void refetchPatient()} />
    ) : (
      <DashboardPage>
        <Panel title="A carregar os documentos…">
          <RowsSkeleton />
        </Panel>
      </DashboardPage>
    );
  }

  const photoRows = photos?.results ?? [];
  const canUpload = hasPermission("patients.create");
  const canEdit = hasPermission("patients.edit");

  return (
    <PatientProfileShell patient={patient}>
      <Panel
        title="Documentos"
        action={
          canUpload ? (
            <Button size="sm" onClick={() => setUploadOpen(true)}>
              Carregar documento
            </Button>
          ) : null
        }
      >
        <Records query={documents} failure="Não foi possível carregar os documentos.">
          {(rows) => (
            <Table<PatientDocument>
              flush
              emptyMessage="Nenhum documento carregado."
              getRowKey={(row) => row.id}
              data={rows}
              columns={[
                {
                  key: "title",
                  header: "Documento",
                  render: (row) => (
                    <div className="min-w-40">
                      <p className="font-medium">{row.title}</p>
                      <p className="mt-0.5 text-xs text-text-muted">
                        {PATIENT_DOCUMENT_TYPE_LABELS[row.document_type]}
                        {row.document_number ? ` · ${row.document_number}` : ""}
                      </p>
                    </div>
                  ),
                },
                {
                  key: "expires_at",
                  header: "Validade",
                  render: (row) =>
                    isExpired(row.expires_at) ? (
                      <span className="font-medium text-amber-700 dark:text-amber-400">
                        Expirou em {formatDisplayDate(row.expires_at)}
                      </span>
                    ) : (
                      formatDisplayDate(row.expires_at)
                    ),
                },
                {
                  key: "created_at",
                  header: "Carregado em",
                  render: (row) => formatDisplayDate(row.created_at),
                },
                {
                  key: "actions",
                  header: "Acções",
                  render: (row) => (
                    <div className="flex items-center gap-2">
                      {row.file_url ? (
                        <a
                          href={row.file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text transition hover:bg-surface-muted focus-ring"
                        >
                          Abrir
                        </a>
                      ) : (
                        <span className="text-xs text-text-muted">Sem ficheiro</span>
                      )}
                      {canEdit ? (
                        <Button size="sm" variant="outline" onClick={() => setDocumentToRemove(row)}>
                          Remover
                        </Button>
                      ) : null}
                    </div>
                  ),
                },
              ]}
            />
          )}
        </Records>
      </Panel>

      {photoRows.length > 0 ? (
        <Panel title="Fotografias">
          <ul className="grid grid-cols-2 gap-4 p-5 lg:grid-cols-4">
            {photoRows.map((photo) => (
              <li key={photo.id} className="overflow-hidden rounded-lg border border-border">
                {photo.file_url ? (
                  <img
                    src={photo.file_url}
                    alt={photo.title ?? "Fotografia do paciente"}
                    className="h-40 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-40 items-center justify-center bg-surface-muted text-sm text-text-muted">
                    Sem imagem
                  </div>
                )}
                <p className="p-3 text-sm text-text">
                  {photo.title ?? "Fotografia"}
                  {photo.is_primary ? <span className="text-text-muted"> · principal</span> : null}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Modal
        open={documentToRemove !== null}
        title="Remover documento"
        description={`Remover «${documentToRemove?.title}» da ficha de ${patient.full_name}?`}
        confirmLabel={deleteMutation.isPending ? "A remover…" : "Remover documento"}
        confirmVariant="danger"
        confirmDisabled={deleteMutation.isPending}
        onConfirm={() => documentToRemove && deleteMutation.mutate(documentToRemove.id)}
        onClose={() => setDocumentToRemove(null)}
      />
      <DocumentUploadModal
        open={uploadOpen}
        isSubmitting={uploadMutation.isPending}
        onClose={() => setUploadOpen(false)}
        onSubmit={(data) => uploadMutation.mutate(data)}
      />
    </PatientProfileShell>
  );
}
