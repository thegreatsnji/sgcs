import { useQuery } from "@tanstack/react-query";

import {
  DashboardHeader,
  DashboardPage,
  GridSkeleton,
  MetricGrid,
  MetricRows,
  Panel,
  PanelNote,
  RowsSkeleton,
} from "@/components/dashboards/DashboardKit";
import type { Tone } from "@/components/dashboards/metrics";
import { ErrorState } from "@/design-system";
import { FinanceSubNav } from "@/features/finance/components/FinanceSubNav";
import {
  EXPENSE_CATEGORY_LABELS,
  formatFinanceCurrency,
  parseCashFlow,
} from "@/features/finance/utils/financeDashboard";
import { financeService } from "@/services/finance/finance.service";

function balanceTone(value: number): Tone {
  return value < 0 ? "danger" : "default";
}

export function FinanceDashboardPage() {
  const { data, isError, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["finance-dashboard"],
    queryFn: financeService.getDashboard,
    refetchInterval: 60_000,
  });

  const flow = data ? parseCashFlow(data.fluxo_caixa) : null;

  return (
    <DashboardPage>
      <DashboardHeader title="Painel financeiro" updatedAt={dataUpdatedAt} stale={isError} />

      <FinanceSubNav />

      {isError && !data ? (
        <ErrorState message="Não foi possível carregar o painel financeiro." onRetry={() => void refetch()} />
      ) : (
        <>
          <Panel title="Hoje" links={[{ to: "/finance/cash", label: "Ver caixas" }]}>
            {data && flow ? (
              <MetricGrid
                columns={5}
                metrics={[
                  {
                    label: "Saldo em caixa",
                    value: formatFinanceCurrency(flow.saldo_actual_caixas),
                    hint: "Caixas abertas, agora",
                    tone: balanceTone(flow.saldo_actual_caixas),
                  },
                  { label: "Entradas", value: formatFinanceCurrency(flow.fluxo_diario.entradas) },
                  { label: "Saídas", value: formatFinanceCurrency(flow.fluxo_diario.saidas) },
                  {
                    label: "Saldo do dia",
                    value: formatFinanceCurrency(flow.saldo_diario),
                    hint: "Entradas menos saídas",
                    tone: balanceTone(flow.saldo_diario),
                  },
                  { label: "Pagamentos", value: data.indicadores.pagamentos_hoje, hint: "Confirmados hoje" },
                ]}
              />
            ) : (
              <GridSkeleton columns={5} />
            )}
          </Panel>

          <Panel title="Este mês" links={[{ to: "/finance/movements", label: "Ver movimentos" }]}>
            {flow ? (
              <MetricGrid
                columns={3}
                metrics={[
                  { label: "Entradas", value: formatFinanceCurrency(flow.fluxo_mensal.entradas) },
                  { label: "Saídas", value: formatFinanceCurrency(flow.fluxo_mensal.saidas) },
                  {
                    label: "Saldo do mês",
                    value: formatFinanceCurrency(flow.saldo_mensal),
                    hint: "Entradas menos saídas",
                    tone: balanceTone(flow.saldo_mensal),
                  },
                ]}
              />
            ) : (
              <GridSkeleton columns={3} />
            )}
          </Panel>

          <Panel
            title="Maiores categorias de despesa"
            description="Despesas pagas desde o início."
            links={[{ to: "/finance/expenses", label: "Ver despesas" }]}
          >
            {!data ? (
              <RowsSkeleton />
            ) : data.top_categorias.length === 0 ? (
              <PanelNote>Ainda não há despesas pagas.</PanelNote>
            ) : (
              <MetricRows
                metrics={data.top_categorias.map((c) => ({
                  label: EXPENSE_CATEGORY_LABELS[c.categoria] ?? c.categoria,
                  value: formatFinanceCurrency(c.total),
                }))}
              />
            )}
          </Panel>
        </>
      )}
    </DashboardPage>
  );
}
