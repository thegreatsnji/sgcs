import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { Skeleton } from "@/design-system";

import { formatTime, type Metric, type Tone } from "./metrics";

type Columns = 2 | 3 | 4 | 5;

const TONE_CLASS: Record<Tone, string> = {
  default: "text-text",
  warning: "text-amber-700 dark:text-amber-400",
  danger: "text-red-700 dark:text-red-400",
};

const COLUMNS_CLASS: Record<Columns, string> = {
  2: "",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
};

export function DashboardPage({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-7xl space-y-6 pb-8">{children}</div>;
}

/** Título do painel. Com `stale`, avisa que os dados no ecrã já não estão a ser actualizados. */
export function DashboardHeader({
  title,
  subtitle,
  updatedAt = 0,
  stale = false,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  updatedAt?: number;
  stale?: boolean;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text">{title}</h1>
        <p className="mt-1 min-h-5 text-sm text-text-muted tabular-nums">
          {subtitle}
          {subtitle && updatedAt > 0 ? " · " : null}
          {updatedAt > 0 ? (
            stale ? (
              <span className="font-medium text-amber-700 dark:text-amber-400">
                Sem ligação; dados das {formatTime(updatedAt)}
              </span>
            ) : (
              `Actualizado às ${formatTime(updatedAt)}`
            )
          ) : null}
        </p>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

export function ActionLink({
  to,
  variant = "secondary",
  children,
}: {
  to: string;
  variant?: "primary" | "secondary";
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className={`inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium transition-colors focus-ring ${
        variant === "primary"
          ? "bg-primary-600 text-white hover:bg-primary-700"
          : "border border-border bg-surface text-text hover:bg-surface-muted"
      }`}
    >
      {children}
    </Link>
  );
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="rounded text-sm font-medium text-primary-700 hover:underline focus-ring dark:text-primary-400"
    >
      {children}
    </Link>
  );
}

export function Panel({
  title,
  description,
  links = [],
  action,
  className = "",
  children,
}: {
  title: string;
  description?: string;
  links?: Array<{ to: string; label: string }>;
  /** Botão no cabeçalho do painel. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`overflow-hidden rounded-xl border border-border bg-surface ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-text">{title}</h2>
          {description ? <p className="mt-0.5 text-sm text-text-muted">{description}</p> : null}
        </div>
        {links.length > 0 ? (
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {links.map((l) => (
              <TextLink key={l.to} to={l.to}>
                {l.label}
              </TextLink>
            ))}
          </div>
        ) : null}
        {action}
      </div>
      {children}
    </section>
  );
}

/** Aviso com uma acção, para o que precisa de ser feito. */
export function ActionNotice({ to, action, children }: { to: string; action: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4">
      <p className="text-sm text-amber-900">{children}</p>
      <ActionLink to={to}>{action}</ActionLink>
    </div>
  );
}

/** Linha de texto dentro de um painel: vazio, erro ou instrução. */
export function PanelNote({ children }: { children: ReactNode }) {
  return <p className="px-5 py-6 text-sm text-text-muted">{children}</p>;
}

/** Indicadores lado a lado; o espaço de 1px entre células desenha as divisórias. */
export function MetricGrid({ metrics, columns }: { metrics: Metric[]; columns: Columns }) {
  return (
    <dl className={`grid grid-cols-2 gap-px bg-border ${COLUMNS_CLASS[columns]}`}>
      {metrics.map((m) => (
        <div
          key={m.label}
          className={`relative bg-surface px-5 py-5 last:odd:col-span-2 lg:last:odd:col-span-1 ${
            m.to ? "transition-colors hover:bg-surface-muted" : ""
          }`}
        >
          <dt className="text-sm text-text-muted">
            {m.to ? (
              <Link to={m.to} className="rounded focus-ring after:absolute after:inset-0">
                {m.label}
              </Link>
            ) : (
              m.label
            )}
          </dt>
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

export function MetricRows({ metrics }: { metrics: Metric[] }) {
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

export function GridSkeleton({ columns }: { columns: Columns }) {
  return (
    <div className={`grid grid-cols-2 gap-5 p-5 ${COLUMNS_CLASS[columns]}`}>
      {Array.from({ length: columns }, (_, i) => (
        <div key={i}>
          <Skeleton className="h-4 w-20" />
          <Skeleton className="mt-2 h-7 w-28" />
        </div>
      ))}
    </div>
  );
}

export function RowsSkeleton() {
  return (
    <div className="space-y-4 p-5">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-5 w-full" />
      ))}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid w-full grid-cols-2 gap-1 rounded-lg border border-border bg-surface p-1 sm:inline-flex sm:w-auto"
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          aria-pressed={value === opt.id}
          onClick={() => onChange(opt.id)}
          className={`rounded-md px-3.5 py-2 text-sm font-medium transition-colors focus-ring ${
            value === opt.id
              ? "bg-primary-600 text-white"
              : "text-text-muted hover:bg-surface-muted hover:text-text"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
