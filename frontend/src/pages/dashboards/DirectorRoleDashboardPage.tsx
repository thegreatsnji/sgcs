import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { ErrorState, Skeleton } from "@/design-system";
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

const PERIODOS: ReadonlyArray<readonly [PeriodoModo, string]> = [
  ["hoje", "Hoje"],
  ["semana", "Esta semana"],
  ["mes", "Este mês"],
  ["personalizado", "Personalizado"],
];

type Tone = "default" | "warning" | "danger";

const TONE_CLASS: Record<Tone, string> = {
  default: "text-text",
  warning: "text-amber-700 dark:text-amber-400",
  danger: "text-red-700 dark:text-red-400",
};

/** A cor só aparece quando há algo a tratar; a zero, o número fica neutro. */
function toneIf(value: number, tone: Tone): Tone {
  return value > 0 ? tone : "default";
}

interface Metric {
  label: string;
  value: string | number;
  hint?: string;
  tone?: Tone;
}

/** Secção do painel: título, ligações e os três estados (a carregar, erro, dados). */
function Panel<T>({
  title,
  description,
  links = [],
  section,
  skeleton,
  children,
}: {
  title: string;
  description?: string;
  links?: Array<{ to: string; label: string }>;
  section: DirectorSection<T> | undefined;
  skeleton: ReactNode;
  children: (data: T) => ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-text">{title}</h2>
          {description ? <p className="mt-0.5 text-sm text-text-muted">{description}</p> : null}
        </div>
        {links.length > 0 ? (
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {links.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className="rounded text-sm font-medium text-primary-700 hover:underline focus-ring dark:text-primary-400"
              >
                {l.label}
              </Link>
            ))}
          </div>
        ) : null}
      </div>
      {!section ? (
        skeleton
      ) : section.ok ? (
        children(section.data)
      ) : (
        <p className="px-5 py-6 text-sm text-text-muted">
          {section.error ?? "Não foi possível carregar este indicador."}
        </p>
      )}
    </section>
  );
}

/** Indicadores lado a lado; o espaço de 1px entre células desenha as divisórias. */
function MetricGrid({ metrics, columns }: { metrics: Metric[]; columns: 4 | 5 }) {
  return (
    <dl
      className={`grid grid-cols-2 gap-px bg-border ${columns === 5 ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}
    >
      {metrics.map((m) => (
        <div
          key={m.label}
          className="bg-surface px-5 py-5 last:odd:col-span-2 lg:last:odd:col-span-1"
        >
          <dt className="text-sm text-text-muted">{m.label}</dt>
          <dd
            className={`mt-1 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl ${TONE_CLASS[m.tone ?? "default"]}`}
          >
            {m.value}
          </dd>
          {m.hint ? <dd className="mt-1 text-xs text-text-muted">{m.hint}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

function MetricRows({ metrics }: { metrics: Metric[] }) {
  return (
    <dl className="divide-y divide-border px-5">
      {metrics.map((m) => (
        <div key={m.label} className="flex items-center justify-between gap-4 py-3">
          <dt className="text-sm text-text-muted">{m.label}</dt>
          <dd className={`text-base font-semibold tabular-nums ${TONE_CLASS[m.tone ?? "default"]}`}>
            {m.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function GridSkeleton({ columns }: { columns: 4 | 5 }) {
  return (
    <div className={`grid grid-cols-2 gap-5 p-5 ${columns === 5 ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
      {Array.from({ length: columns }, (_, i) => (
        <div key={i}>
          <Skeleton className="h-4 w-20" />
          <Skeleton className="mt-2 h-7 w-28" />
        </div>
      ))}
    </div>
  );
}

function RowsSkeleton() {
  return (
    <div className="space-y-4 p-5">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-5 w-full" />
      ))}
    </div>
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
  const actualizadoAs =
    dash.dataUpdatedAt > 0
      ? new Date(dash.dataUpdatedAt).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })
      : null;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-8">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Painel de supervisão</h1>
          <p className="mt-1 min-h-5 text-sm text-text-muted tabular-nums">
            {periodoLabel ? (
              <>
                {periodoLabel}
                {actualizadoAs ? ` · Actualizado às ${actualizadoAs}` : null}
              </>
            ) : aguardaDatas ? (
              "Indique as datas e prima Aplicar."
            ) : null}
          </p>
        </div>

        <div
          role="group"
          aria-label="Período"
          className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-surface p-1 sm:inline-flex sm:self-start xl:self-auto"
        >
          {PERIODOS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={modo === id}
              onClick={() => {
                setModo(id);
                if (id !== "personalizado") setAppliedCustom(null);
              }}
              className={`rounded-md px-3.5 py-2 text-sm font-medium transition-colors focus-ring ${
                modo === id
                  ? "bg-primary-600 text-white"
                  : "text-text-muted hover:bg-surface-muted hover:text-text"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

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

      {dash.isError ? (
        <ErrorState
          message="Não foi possível carregar o painel."
          onRetry={() => void dash.refetch()}
        />
      ) : null}

      {data || dash.isLoading ? (
        <>
          <Panel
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
          </Panel>

          <Panel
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
          </Panel>

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Panel title="Laboratório" section={lab} skeleton={<RowsSkeleton />}>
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
            </Panel>

            <Panel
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
            </Panel>
          </div>

          <Panel title="Serviços faturados" section={servicos} skeleton={<RowsSkeleton />}>
            {(d) =>
              d.itens.length === 0 ? (
                <p className="px-5 py-6 text-sm text-text-muted">Sem linhas de fatura neste período.</p>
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
          </Panel>

          <p className="text-xs text-text-muted">
            Despesas e lucro não estão neste painel enquanto o fluxo de despesas não estiver validado no piloto.
          </p>
        </>
      ) : null}
    </div>
  );
}
