import { useMemo, useState, type ReactNode } from "react";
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
  SegmentedControl,
} from "@/components/dashboards/DashboardKit";
import { toneIf } from "@/components/dashboards/metrics";
import { ErrorState } from "@/design-system";
import { formatCurrency } from "@/features/billing/utils/formatBilling";
import {
  dashboardService,
  type DirectorDashboardData,
  type DirectorSection,
} from "@/services/dashboard";

type PeriodoModo = "hoje" | "semana" | "mes" | "personalizado";

function formatPeriodoLabel(inicio: string, fim: string): string {
  const fmt = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split("-");
    return `${d}/${m}/${y}`;
  };
  const a = fmt(inicio);
  const b = fmt(fim);
  return a === b ? a : `${a} a ${b}`;
}

const PERIODOS: ReadonlyArray<{ id: PeriodoModo; label: string }> = [
  { id: "hoje", label: "Hoje" },
  { id: "semana", label: "Esta semana" },
  { id: "mes", label: "Este mês" },
  { id: "personalizado", label: "Personalizado" },
];

/** Painel ligado a uma secção da resposta: a carregar, erro ou dados. */
function SectionPanel<T>({
  section,
  skeleton,
  children,
  ...panel
}: {
  title: string;
  description?: string;
  links?: Array<{ to: string; label: string }>;
  section: DirectorSection<T> | undefined;
  skeleton: ReactNode;
  children: (data: T) => ReactNode;
}) {
  return (
    <Panel {...panel}>
      {!section ? (
        skeleton
      ) : section.ok ? (
        children(section.data)
      ) : (
        <PanelNote>{section.error ?? "Não foi possível carregar este indicador."}</PanelNote>
      )}
    </Panel>
  );
}

export function DirectorRoleDashboardPage() {
  const [modo, setModo] = useState<PeriodoModo>("hoje");
  const [customInicio, setCustomInicio] = useState("");
  const [customFim, setCustomFim] = useState("");
  const [appliedCustom, setAppliedCustom] = useState<{ inicio: string; fim: string } | null>(null);

  const queryParams = useMemo(() => {
    if (modo === "personalizado") {
      if (!appliedCustom) return null;
      return {
        periodo: "personalizado" as const,
        data_inicio: appliedCustom.inicio,
        data_fim: appliedCustom.fim,
      };
    }
    return { periodo: modo };
  }, [modo, appliedCustom]);

  const dash = useQuery({
    queryKey: ["director-dashboard", queryParams],
    queryFn: () => dashboardService.getDirectorSummary(queryParams!),
    enabled: queryParams != null,
    retry: false,
    refetchInterval: 120_000,
  });

  const data = dash.data as DirectorDashboardData | undefined;
  const fin = data?.financeiro;
  const op = data?.operacional;
  const lab = data?.laboratorio;
  const stock = data?.stock;
  const servicos = data?.servicos_faturados;

  const periodoLabel =
    data?.periodo != null
      ? formatPeriodoLabel(data.periodo.data_inicio, data.periodo.data_fim)
      : null;

  const aguardaDatas = modo === "personalizado" && !appliedCustom;

  return (
    <DashboardPage>
      <DashboardHeader
        title="Painel de supervisão"
        subtitle={periodoLabel ?? (aguardaDatas ? "Indique as datas e prima Aplicar." : undefined)}
        updatedAt={data ? dash.dataUpdatedAt : 0}
        stale={dash.isError}
        actions={
          <SegmentedControl
            label="Período"
            options={PERIODOS}
            value={modo}
            onChange={(id) => {
              setModo(id);
              if (id !== "personalizado") setAppliedCustom(null);
            }}
          />
        }
      />

      {modo === "personalizado" ? (
        <form
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            setAppliedCustom({ inicio: customInicio, fim: customFim });
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm font-medium text-text sm:w-52">
            Data inicial
            <input
              type="date"
              value={customInicio}
              max={customFim || undefined}
              onChange={(e) => setCustomInicio(e.target.value)}
              className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-text focus-ring"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-text sm:w-52">
            Data final
            <input
              type="date"
              value={customFim}
              min={customInicio || undefined}
              onChange={(e) => setCustomFim(e.target.value)}
              className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-text focus-ring"
            />
          </label>
          <button
            type="submit"
            disabled={!customInicio || !customFim}
            className="h-10 rounded-lg bg-primary-600 px-5 text-sm font-medium text-white transition-colors hover:bg-primary-700 focus-ring disabled:cursor-not-allowed disabled:opacity-40"
          >
            Aplicar
          </button>
        </form>
      ) : null}

      {dash.isError && !data ? (
        <ErrorState
          message="Não foi possível carregar o painel."
          onRetry={() => void dash.refetch()}
        />
      ) : null}

      {data || dash.isLoading ? (
        <>
          <SectionPanel
            title="Finanças"
            description="Faturado por data de emissão; recebido por data de pagamento."
            links={[
              { to: "/billing/reducoes/pendentes", label: "Reduções pendentes" },
              { to: "/billing/invoices", label: "Ver faturação" },
            ]}
            section={fin}
            skeleton={<GridSkeleton columns={4} />}
          >
            {(d) => (
              <MetricGrid
                columns={4}
                metrics={[
                  { label: "Faturado", value: formatCurrency(d.total_faturado) },
                  { label: "Recebido", value: formatCurrency(d.total_recebido) },
                  {
                    label: "Saldo pendente",
                    value: formatCurrency(d.saldo_pendente),
                    hint:
                      d.faturas_com_saldo === 1
                        ? "1 fatura com saldo"
                        : `${d.faturas_com_saldo} faturas com saldo`,
                    tone: toneIf(Number(d.saldo_pendente), "warning"),
                  },
                  { label: "Reduções", value: formatCurrency(d.total_reducoes) },
                ]}
              />
            )}
          </SectionPanel>

          <SectionPanel
            title="Atendimento"
            links={[{ to: "/reports", label: "Ver relatórios" }]}
            section={op}
            skeleton={<GridSkeleton columns={5} />}
          >
            {(d) => (
              <MetricGrid
                columns={5}
                metrics={[
                  { label: "Utentes atendidos", value: d.utentes_atendidos, hint: "Check-ins concluídos" },
                  { label: "Consultas", value: d.consultas },
                  { label: "Consultas concluídas", value: d.consultas_concluidas },
                  { label: "Em espera", value: d.consultas_em_espera, hint: "Agora" },
                  {
                    label: "Por concluir",
                    value: d.consultas_por_concluir ?? 0,
                    hint: "Abertas há mais de 3 h",
                    tone: toneIf(d.consultas_por_concluir ?? 0, "warning"),
                  },
                ]}
              />
            )}
          </SectionPanel>

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <SectionPanel title="Laboratório" section={lab} skeleton={<RowsSkeleton />}>
              {(d) => (
                <MetricRows
                  metrics={[
                    { label: "Pendentes", value: d.pedidos_pendentes },
                    { label: "Aguardam regularização", value: d.aguardam_regularizacao },
                    { label: "Aguardam validação", value: d.aguardam_validacao },
                    { label: "Concluídos no período", value: d.concluidos_periodo },
                  ]}
                />
              )}
            </SectionPanel>

            <SectionPanel
              title="Stock de urgência"
              links={[{ to: "/stock", label: "Ver stock" }]}
              section={stock}
              skeleton={<RowsSkeleton />}
            >
              {(d) => (
                <MetricRows
                  metrics={[
                    { label: "Stock baixo", value: d.stock_baixo, tone: toneIf(d.stock_baixo, "warning") },
                    { label: "Sem stock", value: d.sem_stock, tone: toneIf(d.sem_stock, "danger") },
                    {
                      label: "Próximos da validade",
                      value: d.proximos_validade,
                      tone: toneIf(d.proximos_validade, "warning"),
                    },
                    { label: "Expirados", value: d.expirados, tone: toneIf(d.expirados, "danger") },
                  ]}
                />
              )}
            </SectionPanel>
          </div>

          <SectionPanel title="Serviços faturados" section={servicos} skeleton={<RowsSkeleton />}>
            {(d) =>
              d.itens.length === 0 ? (
                <PanelNote>Sem linhas de fatura neste período.</PanelNote>
              ) : (
                <ul className="grid gap-x-10 px-5 py-2 sm:grid-cols-2">
                  {d.itens.map((s) => (
                    <li key={s.servico} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                      <span className="min-w-0 truncate text-text" title={s.servico}>
                        {s.servico}
                      </span>
                      <span className="shrink-0 font-semibold text-text tabular-nums">{s.quantidade}</span>
                    </li>
                  ))}
                </ul>
              )
            }
          </SectionPanel>

          <p className="text-xs text-text-muted">
            Despesas e lucro não estão neste painel enquanto o fluxo de despesas não estiver validado no piloto.
          </p>
        </>
      ) : null}
    </DashboardPage>
  );
}
