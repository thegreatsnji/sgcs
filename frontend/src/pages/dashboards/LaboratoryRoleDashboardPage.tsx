import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import {
  ActionLink,
  DashboardHeader,
  DashboardPage,
  GridSkeleton,
  MetricGrid,
  Panel,
  PanelNote,
  RowsSkeleton,
} from "@/components/dashboards/DashboardKit";
import { ErrorState } from "@/design-system";
import { laboratoryService } from "@/services/laboratory";

export function LaboratoryRoleDashboardPage() {
  const { data, isError, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["laboratory-dashboard"],
    queryFn: laboratoryService.getDashboard,
    refetchInterval: 30_000,
  });

  const { data: pending, isError: pendingError } = useQuery({
    queryKey: ["laboratory-pending-preview"],
    queryFn: () => laboratoryService.getPending({ page: 1 }),
    refetchInterval: 30_000,
  });

  return (
    <DashboardPage>
      <DashboardHeader
        title="Painel laboratorial"
        updatedAt={dataUpdatedAt}
        stale={isError}
        actions={
          <>
            <ActionLink to="/laboratory/results">Resultados</ActionLink>
            <ActionLink to="/laboratory/pending" variant="primary">
              Pedidos pendentes
            </ActionLink>
          </>
        }
      />

      {isError && !data ? (
        <ErrorState message="Não foi possível carregar o painel laboratorial." onRetry={() => void refetch()} />
      ) : (
        <Panel
          title="Pedidos"
          links={[
            { to: "/laboratory/collection", label: "Colheitas" },
            { to: "/laboratory/today", label: "Processamento" },
          ]}
        >
          {data ? (
            <MetricGrid
              columns={4}
              metrics={[
                { label: "Pendentes", value: data.indicadores.pedidos_pendentes, hint: "Na fila", to: "/laboratory/pending" },
                { label: "Em processamento", value: data.indicadores.em_processamento, hint: "Agora", to: "/laboratory/today" },
                { label: "Concluídos hoje", value: data.indicadores.concluidos_hoje },
                {
                  label: "Tempo médio de resposta",
                  value: data.indicadores.tempo_medio_minutos > 0 ? `${data.indicadores.tempo_medio_minutos} min` : "—",
                },
              ]}
            />
          ) : (
            <GridSkeleton columns={4} />
          )}
        </Panel>
      )}

      <Panel title="Pedidos em fila" links={[{ to: "/laboratory/pending", label: "Ver todas" }]}>
        {pending ? (
          pending.results.length === 0 ? (
            <PanelNote>Sem pedidos pendentes.</PanelNote>
          ) : (
            <ul className="divide-y divide-border">
              {pending.results.slice(0, 8).map((order) => (
                <li key={order.id}>
                  <Link
                    to={`/laboratory/${order.id}`}
                    className="flex flex-wrap items-center justify-between gap-x-6 gap-y-0.5 px-5 py-3 transition-colors hover:bg-surface-muted focus-ring"
                  >
                    <span className="text-sm font-medium text-text">{order.paciente.full_name}</span>
                    <span className="text-sm text-text-muted tabular-nums">{order.numero_pedido}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : pendingError ? (
          <PanelNote>Não foi possível carregar os pedidos pendentes.</PanelNote>
        ) : (
          <RowsSkeleton />
        )}
      </Panel>
    </DashboardPage>
  );
}
