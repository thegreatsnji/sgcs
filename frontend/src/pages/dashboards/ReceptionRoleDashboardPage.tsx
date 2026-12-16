import { Link } from "react-router-dom";

import {
  ActionLink,
  DashboardHeader,
  DashboardPage,
  GridSkeleton,
  MetricGrid,
  Panel,
} from "@/components/dashboards/DashboardKit";
import { UI_COPY } from "@/constants/uiCopy";
import { ErrorState } from "@/design-system";
import { ReceptionFinancialSummary } from "@/features/reception/components/ReceptionFinancialSummary";
import { ReceptionQueueNowCard } from "@/features/reception/components/ReceptionQueueNowCard";
import { useReceptionDashboard } from "@/features/reception/hooks/useReceptionDashboard";

export function ReceptionRoleDashboardPage() {
  const { data, isError, refetch, dataUpdatedAt } = useReceptionDashboard();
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

      {data ? <ReceptionQueueNowCard entries={data.queue_preview} /> : null}

      <ReceptionFinancialSummary />
    </DashboardPage>
  );
}
