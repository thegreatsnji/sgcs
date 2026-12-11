import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { DailyBarChart } from "@/components/dashboards/DailyBarChart";
import {
  ActionLink,
  DashboardHeader,
  DashboardPage,
  GridSkeleton,
  MetricGrid,
  MetricRows,
  Panel,
  PanelNote,
  RowsSkeleton,
} from "@/components/dashboards/DashboardKit";
import { toneIf } from "@/components/dashboards/metrics";
import { ErrorState } from "@/design-system";
import { BillingSubNav } from "@/features/billing/components/BillingSubNav";
import { InvoiceTable } from "@/features/billing/components/InvoiceTable";
import { METODO_PAGAMENTO_LABEL, formatCurrency } from "@/features/billing/utils/formatBilling";
import { usePermissions } from "@/hooks/usePermissions";
import { billingService } from "@/services/billing/billing.service";
import { reportsService } from "@/services/reports/reports.service";
import type { Payment } from "@/types/billing";

const TREND_DAYS = 14;

/** Últimos dias até hoje. O servidor só devolve dias com entradas; os restantes contam como zero. */
function lastDays(series: Array<{ data: string; valor: number }>) {
  const byDay = new Map(series.map((p) => [p.data.slice(0, 10), p.valor]));
  const today = new Date();
  return Array.from({ length: TREND_DAYS }, (_, i) => {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (TREND_DAYS - 1 - i));
    const mm = String(day.getMonth() + 1).padStart(2, "0");
    const dd = String(day.getDate()).padStart(2, "0");
    return { name: `${dd}/${mm}`, total: byDay.get(`${day.getFullYear()}-${mm}-${dd}`) ?? 0 };
  });
}

function totalsByMethod(payments: Payment[]) {
  const totals = new Map<string, number>();
  for (const p of payments) {
    const label = METODO_PAGAMENTO_LABEL[p.metodo_pagamento] ?? p.metodo_pagamento;
    totals.set(label, (totals.get(label) ?? 0) + Number(p.valor));
  }
  return [...totals].sort((a, b) => b[1] - a[1]);
}

export function BillingDashboardPage() {
  const { hasPermission } = usePermissions();
  const canSeeTrend = hasPermission("reports.statistics");

  const { data, isError, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["billing-dashboard"],
    queryFn: billingService.getDashboard,
    refetchInterval: 30_000,
  });

  const invoices = useQuery({
    queryKey: ["billing-invoices-preview"],
    queryFn: () => billingService.listInvoices({ page: 1 }),
  });

  const charts = useQuery({
    queryKey: ["reports-charts"],
    queryFn: reportsService.getCharts,
    enabled: canSeeTrend,
  });

  const payments = useQuery({
    queryKey: ["billing-payments-preview"],
    queryFn: () => billingService.listPayments({ page: 1, page_size: 100, estado: "CONFIRMADO" }),
  });

  const trend = useMemo(() => lastDays(charts.data?.receitas ?? []), [charts.data]);
  const methods = useMemo(() => totalsByMethod(payments.data?.results ?? []), [payments.data]);
  const paymentCount = payments.data?.results.length ?? 0;

  return (
    <DashboardPage>
      <DashboardHeader
        title="Painel de faturação"
        updatedAt={dataUpdatedAt}
        stale={isError}
        actions={
          hasPermission("billing.create") ? (
            <ActionLink to="/billing/invoices/new" variant="primary">
              Nova fatura
            </ActionLink>
          ) : undefined
        }
      />

      <BillingSubNav />

      {isError && !data ? (
        <ErrorState message="Não foi possível carregar o painel de faturação." onRetry={() => void refetch()} />
      ) : (
        <Panel title="Resumo">
          {data ? (
            <MetricGrid
              columns={5}
              metrics={[
                {
                  label: "Recebido hoje",
                  value: formatCurrency(data.indicadores.receita_hoje),
                  hint:
                    data.indicadores.pagamentos_do_dia === 1
                      ? "1 pagamento"
                      : `${data.indicadores.pagamentos_do_dia} pagamentos`,
                },
                { label: "Recebido este mês", value: formatCurrency(data.indicadores.receita_mensal) },
                { label: "Faturas emitidas hoje", value: data.indicadores.faturas_emitidas_hoje },
                {
                  label: "Faturas pendentes",
                  value: data.indicadores.faturas_pendentes,
                  hint: "Ainda sem pagamento",
                  tone: toneIf(data.indicadores.faturas_pendentes, "warning"),
                },
                { label: "Faturas pagas", value: data.indicadores.faturas_pagas, hint: "Desde o início" },
              ]}
            />
          ) : (
            <GridSkeleton columns={5} />
          )}
        </Panel>
      )}

      {canSeeTrend ? (
        <Panel title="Entradas por dia" description={`Últimos ${TREND_DAYS} dias.`}>
          {charts.data ? (
            trend.some((d) => d.total > 0) ? (
              <DailyBarChart data={trend} seriesName="Entradas" formatValue={formatCurrency} compactAxis />
            ) : (
              <PanelNote>Sem entradas nos últimos {TREND_DAYS} dias.</PanelNote>
            )
          ) : charts.isError ? (
            <PanelNote>Não foi possível carregar as entradas por dia.</PanelNote>
          ) : (
            <RowsSkeleton />
          )}
        </Panel>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel
          title="Métodos de pagamento"
          description={
            paymentCount > 1 ? `Últimos ${paymentCount} pagamentos confirmados.` : "Pagamentos confirmados."
          }
          links={[{ to: "/billing/payments", label: "Ver pagamentos" }]}
        >
          {payments.data ? (
            methods.length === 0 ? (
              <PanelNote>Sem pagamentos confirmados.</PanelNote>
            ) : (
              <MetricRows metrics={methods.map(([label, total]) => ({ label, value: formatCurrency(total) }))} />
            )
          ) : payments.isError ? (
            <PanelNote>Não foi possível carregar os pagamentos.</PanelNote>
          ) : (
            <RowsSkeleton />
          )}
        </Panel>

        {data || !isError ? (
          <Panel
            title="Serviços mais faturados"
            description="Quantidade desde o início."
            links={[{ to: "/billing/services", label: "Ver serviços" }]}
          >
            {!data ? (
              <RowsSkeleton />
            ) : data.servicos_mais_vendidos.length === 0 ? (
              <PanelNote>Sem serviços faturados.</PanelNote>
            ) : (
              <MetricRows
                metrics={data.servicos_mais_vendidos.map((s) => ({
                  label: s.servico,
                  value: s.quantidade.toLocaleString("pt-PT"),
                }))}
              />
            )}
          </Panel>
        ) : null}
      </div>

      <Panel title="Faturas recentes" links={[{ to: "/billing/invoices", label: "Ver todas" }]}>
        {invoices.data ? (
          <InvoiceTable invoices={invoices.data.results.slice(0, 8)} flush />
        ) : invoices.isError ? (
          <PanelNote>Não foi possível carregar as faturas.</PanelNote>
        ) : (
          <RowsSkeleton />
        )}
      </Panel>
    </DashboardPage>
  );
}
