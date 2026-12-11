import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import {
  ActionLink,
  DashboardHeader,
  DashboardPage,
  RowsSkeleton,
} from "@/components/dashboards/DashboardKit";
import { RECEPTION_PAGE_SIZE } from "@/constants/reception";
import { ErrorState, Modal, Pagination, useToast } from "@/design-system";
import { QueueTable } from "@/features/reception/components/QueueTable";
import { ReceptionDoctorNotifyPanel } from "@/features/reception/components/ReceptionDoctorNotifyPanel";
import { useReceptionQueue } from "@/features/reception/hooks/useReceptionQueue";
import { receptionService } from "@/services/reception";
import type { WaitingQueueEntry } from "@/types/reception";
import { getApiErrorMessage } from "@/utils/api-error";

type DoctorFilter = "all" | "unassigned" | number;

export function WaitingQueuePage() {
  const { showToast } = useToast();
  const [page, setPage] = useState(1);
  const [doctorFilter, setDoctorFilter] = useState<DoctorFilter>("all");
  const [assignTarget, setAssignTarget] = useState<WaitingQueueEntry | null>(null);

  const queueParams =
    doctorFilter === "all"
      ? { page }
      : doctorFilter === "unassigned"
        ? { page, unassigned: true as const }
        : { page, doctor: doctorFilter };

  const { data, isError, dataUpdatedAt, refetch } = useReceptionQueue(queueParams);

  const { data: doctorOptions } = useQuery({
    queryKey: ["reception-queue-doctor-filter"],
    queryFn: async () => {
      const opts = await receptionService.getDoctorAssignmentOptions();
      return { doctors: opts.doctors.map((d) => ({ id: d.id, full_name: d.full_name })) };
    },
  });

  const callMutation = useMutation({
    mutationFn: (entry: WaitingQueueEntry) =>
      receptionService.updateQueueEntry(entry.id, { status: "CALLED" }),
    onSuccess: (_result, entry) => {
      showToast(`${entry.patient.full_name} foi chamado.`, "success");
      void refetch();
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
  });

  // A fila encolhe enquanto o ecrã está aberto: a página actual pode deixar de existir.
  useEffect(() => {
    if (isError && page > 1) setPage(1);
  }, [isError, page]);

  const count = data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(count / RECEPTION_PAGE_SIZE));
  const filtered = doctorFilter !== "all";

  return (
    <DashboardPage>
      <DashboardHeader
        title="Fila de espera"
        subtitle={data && !filtered ? `${count} ${count === 1 ? "utente" : "utentes"} na fila` : undefined}
        updatedAt={dataUpdatedAt}
        stale={isError}
        actions={
          <ActionLink to="/reception/atendimento?passo=1" variant="primary">
            Novo atendimento
          </ActionLink>
        }
      />

      <section className="overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold text-text">Utentes</h2>
          <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 sm:w-auto">
            <label htmlFor="queue-doctor-filter" className="text-sm text-text-muted">
              Médico
            </label>
            <select
              id="queue-doctor-filter"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-100 sm:w-64 dark:focus:ring-primary-900"
              value={String(doctorFilter)}
              onChange={(e) => {
                const v = e.target.value;
                setPage(1);
                setDoctorFilter(v === "all" || v === "unassigned" ? v : Number(v));
              }}
            >
              <option value="all">Todos os médicos</option>
              <option value="unassigned">Por atribuir</option>
              {(doctorOptions?.doctors ?? []).map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.full_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {data ? (
          <>
            <QueueTable
              entries={data.results}
              emptyMessage={
                filtered ? "Nenhum utente na fila com este filtro." : "Nenhum utente na fila de espera."
              }
              onAssign={setAssignTarget}
              onCall={(entry) => callMutation.mutate(entry)}
              callingId={callMutation.isPending ? callMutation.variables.id : null}
            />
            {totalPages > 1 ? (
              <div className="border-t border-border px-5 py-3">
                <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
              </div>
            ) : null}
          </>
        ) : isError ? (
          <div className="p-5">
            <ErrorState message="Não foi possível carregar a fila." onRetry={() => void refetch()} />
          </div>
        ) : (
          <RowsSkeleton />
        )}
      </section>

      <Modal
        open={Boolean(assignTarget)}
        title={assignTarget?.assigned_doctor ? "Alterar médico" : "Encaminhar para médico"}
        description={
          assignTarget
            ? `${assignTarget.patient.full_name} · ${assignTarget.patient.patient_number}`
            : undefined
        }
        cancelLabel="Fechar"
        onClose={() => setAssignTarget(null)}
      >
        {assignTarget ? (
          <ReceptionDoctorNotifyPanel
            embedded
            queueEntryId={assignTarget.id}
            patientId={assignTarget.patient.id}
            patientName={assignTarget.patient.full_name}
            checkInId={assignTarget.check_in_id}
            paymentConfirmed
            reassign={Boolean(assignTarget.assigned_doctor)}
            onNotified={() => {
              setAssignTarget(null);
              void refetch();
            }}
            onSkip={() => setAssignTarget(null)}
          />
        ) : null}
      </Modal>
    </DashboardPage>
  );
}
