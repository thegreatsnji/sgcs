import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { Panel, PanelNote, RowsSkeleton } from "@/components/dashboards/DashboardKit";
import { Button, useToast } from "@/design-system";
import { receptionService } from "@/services/reception";
import type { DoctorAssignmentOption } from "@/types/reception";
import { getApiErrorMessage } from "@/utils/api-error";

export interface ReceptionDoctorNotifyPanelProps {
  queueEntryId: number | null;
  patientId: number | null;
  patientName: string;
  checkInId?: number | null;
  /** Fluxo SauVida: pagamento já efectuado na receção. */
  paidFirst?: boolean;
  /** Pagamento confirmado hoje — obrigatório antes de notificar médico. */
  paymentConfirmed?: boolean;
  /** Já existe médico atribuído (reatribuição). */
  reassign?: boolean;
  /** Dentro de uma janela que já tem título: sem moldura nem cabeçalho próprios. */
  embedded?: boolean;
  onNotified?: () => void;
  onSkip?: () => void;
}

function Frame({
  embedded,
  title,
  description,
  children,
}: {
  embedded: boolean;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  if (embedded) return <div className="-mx-6 -my-4">{children}</div>;
  return (
    <Panel title={title} description={description}>
      {children}
    </Panel>
  );
}

function sortDoctorsForDesk(doctors: DoctorAssignmentOption[]): DoctorAssignmentOption[] {
  return [...doctors].sort((a, b) => {
    if (a.available !== b.available) return a.available ? -1 : 1;
    if (a.waiting_count !== b.waiting_count) return a.waiting_count - b.waiting_count;
    return a.full_name.localeCompare(b.full_name, "pt");
  });
}

export function ReceptionDoctorNotifyPanel({
  queueEntryId,
  patientId,
  patientName,
  checkInId = null,
  paidFirst = false,
  paymentConfirmed = true,
  reassign = false,
  embedded = false,
  onNotified,
  onSkip,
}: ReceptionDoctorNotifyPanelProps) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [doctorId, setDoctorId] = useState<number | null>(null);
  /** Já encaminhado (ex.: médico escolhido na triagem) e a receção quer mudar. */
  const [changing, setChanging] = useState(false);
  const isReassign = reassign || changing;

  const { data: doctorOptions, isLoading: doctorsLoading } = useQuery({
    queryKey: ["doctor-assignment-options", patientId, queueEntryId, checkInId],
    queryFn: () =>
      receptionService.getDoctorAssignmentOptions(patientId ?? undefined, {
        queue_id: queueEntryId ?? undefined,
        check_in_id: checkInId ?? undefined,
      }),
    enabled: paymentConfirmed && patientId != null,
  });

  const sortedDoctors = useMemo(
    () => sortDoctorsForDesk(doctorOptions?.doctors ?? []),
    [doctorOptions?.doctors],
  );

  useEffect(() => {
    // Preservar médico da marcação quando válido — sem auto-balanceamento.
    const scheduled = doctorOptions?.scheduled_doctor;
    if (scheduled?.available) {
      setDoctorId(scheduled.id);
      return;
    }
    setDoctorId(null);
  }, [doctorOptions?.scheduled_doctor]);

  const assignMutation = useMutation({
    mutationFn: () => {
      if (!queueEntryId) throw new Error("Sem entrada na fila.");
      if (!doctorId) throw new Error("Seleccione o médico.");
      return receptionService.assignToDoctor({ queue_id: queueEntryId, doctor_id: doctorId });
    },
    onSuccess: (result) => {
      const doctorLabel = result.consulta?.doctor_name ?? "médico";
      showToast(
        isReassign ? `Médico alterado para ${doctorLabel}.` : `Utente encaminhado para ${doctorLabel}.`,
        "success",
      );
      setChanging(false);
      void queryClient.invalidateQueries({ queryKey: ["doctor-assignment-options"] });
      void queryClient.invalidateQueries({ queryKey: ["reception-queue"] });
      onNotified?.();
    },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  const callMutation = useMutation({
    mutationFn: () => {
      if (!queueEntryId) throw new Error("Sem entrada na fila.");
      return receptionService.updateQueueEntry(queueEntryId, { status: "CALLED" });
    },
    onSuccess: () => showToast("Utente chamado (sala de espera).", "success"),
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  if (!paymentConfirmed) {
    return (
      <Frame embedded={embedded} title="Encaminhar para médico">
        <PanelNote>Registe o pagamento e imprima o recibo antes de encaminhar para o médico.</PanelNote>
      </Frame>
    );
  }

  if (!queueEntryId) {
    return (
      <Frame embedded={embedded} title="Encaminhar para médico">
        <div className="space-y-4 p-5">
          <p className="text-sm text-text-muted">
            Este utente não tem entrada na fila. Volte à triagem ou continue a partir do painel da receção.
          </p>
          {onSkip ? (
            <Button type="button" variant="outline" onClick={onSkip}>
              Voltar
            </Button>
          ) : null}
        </div>
      </Frame>
    );
  }

  const preferred = doctorOptions?.preferred_doctor;
  const scheduled = doctorOptions?.scheduled_doctor;
  const assigned = doctorOptions?.assigned_doctor;
  const availableCount = sortedDoctors.filter((d) => d.available).length;

  if (assigned && !reassign && !changing) {
    return (
      <Frame embedded={embedded} title="Médico" description={`${patientName} já foi encaminhado na triagem.`}>
        <div className="space-y-4 p-5">
          <div>
            <p className="text-base font-semibold text-text">{assigned.full_name}</p>
            <p className="mt-0.5 text-sm text-text-muted">O utente está na fila deste médico.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => callMutation.mutate()}
              disabled={callMutation.isPending}
            >
              {callMutation.isPending ? "A chamar…" : "Chamar utente"}
            </Button>
            {assigned.can_reassign ? (
              <Button type="button" variant="outline" onClick={() => setChanging(true)}>
                Alterar médico
              </Button>
            ) : (
              <p className="text-sm text-text-muted">
                A consulta já começou. O médico não pode ser alterado.
              </p>
            )}
          </div>
        </div>
      </Frame>
    );
  }

  return (
    <Frame
      embedded={embedded}
      title={isReassign ? "Alterar médico" : "Encaminhar para médico"}
      description={
        paidFirst
          ? `${patientName} já pagou. Escolha o médico disponível que vai atender.`
          : `${patientName} está na fila. Escolha o médico conforme a disponibilidade.`
      }
    >
      {doctorsLoading ? (
        <RowsSkeleton />
      ) : (
        <div className="space-y-4 p-5">
          {scheduled ? (
            <p className="text-sm text-text-muted">
              Médico da marcação: <strong className="text-text">{scheduled.full_name}</strong>
              {scheduled.available ? (
                <span> · disponível</span>
              ) : (
                <span className="text-amber-700 dark:text-amber-300">
                  · indisponível: seleccione outro médico
                </span>
              )}
            </p>
          ) : preferred ? (
            <p className="text-sm text-text-muted">
              Médico habitual: <strong className="text-text">{preferred.full_name}</strong>
              {preferred.available ? (
                <span> · disponível</span>
              ) : (
                <span className="text-amber-700 dark:text-amber-300">
                  · indisponível: escolha outro médico
                </span>
              )}
            </p>
          ) : null}

          {sortedDoctors.length === 0 ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
              Não há médicos activos no sistema. O utente permanece na fila — o pagamento já registado
              não se perde. Encaminhe quando houver médico disponível.
            </p>
          ) : null}

          {sortedDoctors.length > 0 && availableCount === 0 ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
              Todos os médicos estão em consulta. O utente permanece na fila; volte a encaminhar quando
              houver disponibilidade.
            </p>
          ) : null}

          {sortedDoctors.length > 0 ? (
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm text-text-muted">
                {availableCount} {availableCount === 1 ? "médico disponível" : "médicos disponíveis"} agora
              </legend>
              <ul className="space-y-2">
                {sortedDoctors.map((doc) => {
                  const selected = doctorId === doc.id;
                  const label =
                    doc.availability_label ??
                    (doc.available ? "Disponível" : "Indisponível");
                  return (
                    <li key={doc.id}>
                      <label
                        className={[
                          "flex items-start gap-3 rounded-lg border px-4 py-3 transition-colors",
                          !doc.available
                            ? "cursor-not-allowed border-border bg-surface-muted/40 opacity-70"
                            : selected
                              ? "cursor-pointer border-primary-600 bg-primary-50/60 dark:bg-primary-950/30"
                              : "cursor-pointer border-border bg-surface hover:bg-surface-muted",
                        ].join(" ")}
                      >
                        <input
                          type="radio"
                          name="doctor_id"
                          className="mt-0.5 h-4 w-4 accent-primary-600"
                          value={doc.id}
                          checked={selected}
                          disabled={!doc.available}
                          onChange={() => setDoctorId(doc.id)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-text">{doc.full_name}</span>
                          <span className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-text-muted">
                            <span
                              className={
                                doc.available
                                  ? "text-text-muted"
                                  : "font-medium text-amber-700 dark:text-amber-300"
                              }
                            >
                              {label}
                            </span>
                            {doc.is_preferred ? <span>· habitual</span> : null}
                            {scheduled?.id === doc.id ? <span>· marcação</span> : null}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          ) : null}
        </div>
      )}

      <div className="flex flex-wrap gap-3 border-t border-border px-5 py-4">
        {changing ? (
          <Button type="button" variant="ghost" onClick={() => setChanging(false)}>
            Cancelar
          </Button>
        ) : null}
        {!isReassign ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => callMutation.mutate()}
            disabled={callMutation.isPending}
          >
            {callMutation.isPending ? "A chamar…" : "Chamar utente"}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="primary"
          onClick={() => assignMutation.mutate()}
          disabled={assignMutation.isPending || !doctorId}
        >
          {assignMutation.isPending
            ? "A confirmar…"
            : isReassign
              ? "Confirmar alteração"
              : "Encaminhar para médico"}
        </Button>
      </div>
    </Frame>
  );
}
