import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { ActionLink, Panel, PanelNote, RowsSkeleton } from "@/components/dashboards/DashboardKit";
import { Badge, Button, Modal, useToast } from "@/design-system";
import { TRIAGE_WAITING_KEY, useTriageWaiting } from "@/features/reception/hooks/useTriageWaiting";
import { receptionService } from "@/services/reception";
import type { TriageWaitingEntry } from "@/types/reception";
import { getApiErrorMessage } from "@/utils/api-error";

function espera(minutos: number): string {
  if (minutos < 1) return "Chegou agora";
  if (minutos < 60) return `Espera há ${minutos} min`;
  const resto = minutos % 60;
  return `Espera há ${Math.floor(minutos / 60)} h${resto ? ` ${resto} min` : ""}`;
}

/** Utentes enviados pela Receção que ainda não fizeram a triagem. */
export function TriageWaitingPanel({
  triageUrl,
  description,
  hideWhenEmpty = false,
  primary = false,
}: {
  triageUrl: (patientId: number) => string;
  description?: string;
  hideWhenEmpty?: boolean;
  /** Destaca o botão de triagem: é a tarefa principal de quem vê a lista. */
  primary?: boolean;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [removing, setRemoving] = useState<TriageWaitingEntry | null>(null);
  const { data, isError, refetch } = useTriageWaiting();

  const remove = useMutation({
    mutationFn: receptionService.removeTriageWaiting,
    onSuccess: () => {
      showToast("Utente retirado da lista.", "success");
      setRemoving(null);
      void queryClient.invalidateQueries({ queryKey: TRIAGE_WAITING_KEY });
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
  });

  if (hideWhenEmpty && !isError && !data?.length) return null;

  return (
    <Panel
      title={data?.length ? `À espera de triagem (${data.length})` : "À espera de triagem"}
      description={isError && data ? "Sem ligação; a lista pode estar desactualizada." : description}
    >
      {isError && !data ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <p className="text-sm text-text-muted">Não foi possível carregar a lista de espera.</p>
          <Button type="button" size="sm" variant="secondary" onClick={() => void refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : !data ? (
        <RowsSkeleton />
      ) : data.length === 0 ? (
        <PanelNote>Ninguém à espera. Os utentes enviados pela Receção aparecem aqui.</PanelNote>
      ) : (
        <ul className="divide-y divide-border">
          {data.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-text">{entry.patient_name}</p>
                  {entry.urgente ? <Badge variant="danger">Urgente</Badge> : null}
                </div>
                <p className="mt-0.5 text-sm text-text-muted tabular-nums">
                  {[entry.patient_number, entry.age != null ? `${entry.age} anos` : "", espera(entry.minutos)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Retirar ${entry.patient_name} da lista`}
                  onClick={() => setRemoving(entry)}
                >
                  Retirar
                </Button>
                <ActionLink to={triageUrl(entry.patient_id)} variant={primary ? "primary" : "secondary"}>
                  Fazer triagem
                </ActionLink>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal
        open={removing != null}
        title="Retirar da lista?"
        description={
          removing
            ? `${removing.patient_name} deixa de estar à espera de triagem. Use se o utente se foi embora ou foi enviado por engano.`
            : undefined
        }
        confirmLabel="Retirar"
        confirmVariant="danger"
        confirmDisabled={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
        onClose={() => setRemoving(null)}
      />
    </Panel>
  );
}
