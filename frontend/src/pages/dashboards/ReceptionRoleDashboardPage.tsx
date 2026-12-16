import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import {
  ActionLink,
  ActionNotice,
  DashboardHeader,
  DashboardPage,
  GridSkeleton,
  MetricGrid,
  Panel,
  TextLink,
} from "@/components/dashboards/DashboardKit";
import { UI_COPY } from "@/constants/uiCopy";
import { ErrorState } from "@/design-system";
import { ReceptionFinancialSummary } from "@/features/reception/components/ReceptionFinancialSummary";
import { ReceptionQueueNowCard } from "@/features/reception/components/ReceptionQueueNowCard";
import { TriageWaitingPanel } from "@/features/reception/components/TriageWaitingPanel";
import { buildAtendimentoUrl } from "@/features/reception/constants/atendimentoSteps";
import { receptionService } from "@/services/reception";
import { useReceptionDashboard } from "@/features/reception/hooks/useReceptionDashboard";

export function ReceptionRoleDashboardPage() {
  const { data, isError, refetch, dataUpdatedAt } = useReceptionDashboard();
  const { data: exames } = useQuery({
    queryKey: ["pending-clinical-lab-orders", "AGUARDA_REGULARIZACAO"],
    queryFn: () => receptionService.getPendingClinicalLabOrders({ estado_faturacao: "AGUARDA_REGULARIZACAO" }),
    refetchInterval: 30_000,
  });
  const examesPorCobrar = exames?.length ?? 0;
  const retornos = data?.retornos ?? [];
  const copy = UI_COPY.reception;
  const emergencies = data?.cards.active_emergencies ?? 0;

  return (
    <DashboardPage>
      <DashboardHeader
        title={copy.dashboardTitle}
        updatedAt={dataUpdatedAt}
        stale={isError}
        actions={
          <ActionLink to="/reception/atendimento?passo=1" variant="primary">
            {copy.startAtendimento}
          </ActionLink>
        }
      />

      {emergencies > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-xl border border-red-200 bg-red-50 px-5 py-4 dark:border-red-900/50 dark:bg-red-950/40"
        >
          <p className="text-sm font-semibold text-red-800 dark:text-red-300">
            {emergencies} {emergencies === 1 ? copy.emergencyInQueue : "Emergências na fila"}
          </p>
          <Link
            to="/reception/atendimento?passo=3"
            className="rounded text-sm font-semibold text-red-700 hover:underline focus-ring dark:text-red-300"
          >
            Abrir atendimento
          </Link>
        </div>
      )}

      {examesPorCobrar > 0 && (
        <ActionNotice to="/reception/lab-orders" action="Cobrar exames">
          {examesPorCobrar === 1
            ? "1 exame pedido pelo médico espera pagamento."
            : `${examesPorCobrar} exames pedidos pelo médico esperam pagamento.`}
        </ActionNotice>
      )}

      {isError && !data ? (
        <ErrorState message={UI_COPY.states.loadErrorReception} onRetry={() => void refetch()} />
      ) : (
        <Panel title="Hoje">
          {data ? (
            <MetricGrid
              columns={3}
              metrics={[
                { label: copy.kpiWaiting, value: data.cards.patients_waiting, hint: "Agora", to: "/reception/queue" },
                {
                  label: "Tempo médio de espera",
                  value: data.cards.patients_waiting > 0 ? `${Math.round(data.cards.average_wait_minutes)} min` : "—",
                },
                { label: copy.kpiAttendedToday, value: data.cards.attended_today },
              ]}
            />
          ) : (
            <GridSkeleton columns={3} />
          )}
        </Panel>
      )}

      <TriageWaitingPanel
        hideWhenEmpty
        description="Enviados à enfermagem. Depois da triagem passam para a fila, abaixo."
        triageUrl={(id) => buildAtendimentoUrl({ passo: 2, paciente: id })}
      />

      {data ? <ReceptionQueueNowCard entries={data.queue_preview} /> : null}

      {retornos.length > 0 && (
        <Panel
          title="Retornos pedidos pelo médico"
          description="Próximos 7 dias e atrasados, ainda sem consulta marcada. Ligue ao utente e marque."
        >
          <ul className="divide-y divide-border">
            {retornos.map((r) => (
              <li
                key={`${r.patient_id}-${r.data_retorno}`}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-text">{r.patient_name}</p>
                  <p className="mt-0.5 text-xs text-text-muted tabular-nums">
                    {r.data_retorno.split("-").reverse().join("/")}
                    {r.patient_phone ? ` · ${r.patient_phone}` : ""}
                    {r.doctor ? ` · ${r.doctor}` : ""}
                  </p>
                </div>
                <TextLink to={`/appointments/new?paciente=${r.patient_id}`}>Marcar consulta</TextLink>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <ReceptionFinancialSummary />
    </DashboardPage>
  );
}
