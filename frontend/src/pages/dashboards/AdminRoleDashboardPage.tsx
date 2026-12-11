import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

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
import type { Metric } from "@/components/dashboards/metrics";
import { ROLE_LABELS } from "@/constants/roles";
import { ErrorState } from "@/design-system";
import { dashboardService } from "@/services/dashboard";
import { settingsService } from "@/services/settings/settings.service";

function statusMetric(label: string, value: unknown): Metric {
  const check = value && typeof value === "object" ? (value as { ok?: boolean }) : {};
  if (check.ok === true) return { label, value: "Operacional" };
  if (check.ok === false) return { label, value: "Com falha", tone: "danger" };
  return { label, value: "Indisponível", tone: "warning" };
}

function formatBackupDate(value: unknown): string {
  if (typeof value !== "string" || !value) return "Sem registos";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("pt-PT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function text(value: unknown): string {
  return typeof value === "string" && value ? value : "—";
}

export function AdminRoleDashboardPage() {
  const { data, isError, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: dashboardService.getAdminSummary,
    refetchInterval: 60_000,
  });

  const { data: system, isError: systemError } = useQuery({
    queryKey: ["settings-system-dashboard"],
    queryFn: settingsService.getSystemDashboard,
    refetchInterval: 60_000,
  });

  const monitor = system?.monitorizacao ?? {};

  const loginChartData = (data?.logins_by_day ?? []).slice(-7).map((item) => {
    const [, month, day] = item.date.slice(0, 10).split("-");
    return { name: `${day}/${month}`, total: item.count };
  });

  return (
    <DashboardPage>
      <DashboardHeader
        title="Painel do administrador"
        updatedAt={dataUpdatedAt}
        stale={isError}
        actions={
          <ActionLink to="/admin/users" variant="primary">
            Gerir utilizadores
          </ActionLink>
        }
      />

      <Panel title="Estado do sistema" links={[{ to: "/settings/system", label: "Monitorização" }]}>
        {system && !systemError ? (
          <MetricGrid
            columns={4}
            metrics={[
              statusMetric("Estado geral", { ok: monitor.health === "ok" }),
              statusMetric("Base de dados", monitor.database),
              statusMetric("Cache", monitor.redis),
              statusMetric("Tarefas em fundo", monitor.celery),
            ]}
          />
        ) : systemError ? (
          <PanelNote>Não foi possível verificar o estado do sistema.</PanelNote>
        ) : (
          <GridSkeleton columns={4} />
        )}
      </Panel>

      {isError && !data ? (
        <ErrorState
          message="Não foi possível carregar o painel de administração."
          onRetry={() => void refetch()}
        />
      ) : (
        <>
          <Panel title="Utilização">
            {data ? (
              <MetricGrid
                columns={4}
                metrics={[
                  {
                    label: "Utilizadores activos",
                    value: data.cards.active_users,
                    hint: `${data.cards.total_users} no total · ${data.cards.inactive_users} inactivos`,
                  },
                  { label: "Sessões em linha", value: data.cards.active_sessions, hint: "Agora" },
                  {
                    label: "Pacientes",
                    value: data.cards.total_patients.toLocaleString("pt-PT"),
                    hint: `${data.cards.new_patients_week} novos esta semana`,
                  },
                  {
                    label: "Novos utilizadores",
                    value: data.cards.new_users_week,
                    hint: "Esta semana",
                  },
                ]}
              />
            ) : (
              <GridSkeleton columns={4} />
            )}
          </Panel>

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Panel title="Acessos nos últimos 7 dias" links={[{ to: "/admin/audit", label: "Auditoria" }]}>
              {!data ? (
                <RowsSkeleton />
              ) : loginChartData.length === 0 ? (
                <PanelNote>Sem dados de acesso recentes.</PanelNote>
              ) : (
                <div className="h-64 px-3 py-5">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={loginChartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="var(--color-border)" />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 12, fill: "var(--color-text-muted)" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 12, fill: "var(--color-text-muted)" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: "var(--color-surface-muted)" }}
                        contentStyle={{
                          borderRadius: 8,
                          border: "1px solid var(--color-border)",
                          background: "var(--color-surface-elevated)",
                          color: "var(--color-text)",
                        }}
                      />
                      <Bar
                        dataKey="total"
                        name="Acessos"
                        fill="var(--color-primary-600)"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={40}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>

            <Panel
              title="Utilizadores por perfil"
              links={[{ to: "/admin/permissions", label: "Perfis e permissões" }]}
            >
              {!data ? (
                <RowsSkeleton />
              ) : data.users_by_role.length === 0 ? (
                <PanelNote>Sem perfis registados.</PanelNote>
              ) : (
                <MetricRows
                  metrics={data.users_by_role.map((item) => ({
                    label: ROLE_LABELS[item.role as keyof typeof ROLE_LABELS] ?? item.role,
                    value: item.count,
                  }))}
                />
              )}
            </Panel>
          </div>

          <Panel title="Últimos acessos">
            {!data ? (
              <RowsSkeleton />
            ) : data.recent_logins.length === 0 ? (
              <PanelNote>Sem acessos recentes.</PanelNote>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-text-muted">
                      <th className="px-5 py-3 font-medium">Utilizador</th>
                      <th className="px-5 py-3 font-medium">E-mail</th>
                      <th className="px-5 py-3 font-medium">Endereço IP</th>
                      <th className="px-5 py-3 text-right font-medium">Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.recent_logins.slice(0, 8).map((item, index) => (
                      <tr key={index}>
                        <td className="px-5 py-3 font-medium whitespace-nowrap text-text">{item.user}</td>
                        <td className="px-5 py-3 text-text-muted">{item.email || "—"}</td>
                        <td className="px-5 py-3 text-text-muted tabular-nums">{item.ip_address || "—"}</td>
                        <td className="px-5 py-3 text-right whitespace-nowrap text-text-muted tabular-nums">
                          {item.created_at}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}

      {system ? (
        <Panel
          title="Plataforma"
          links={[
            { to: "/settings/backups", label: "Cópias de segurança" },
            { to: "/settings/feature-flags", label: "Funcionalidades" },
          ]}
        >
          <MetricRows
            metrics={[
              { label: "Versão", value: text(monitor.versao) },
              { label: "Ambiente", value: text(monitor.ambiente) },
              {
                label: "Funcionalidades activas",
                value: (system.feature_flags ?? []).filter((f) => f.activo).length,
              },
              {
                label: "Última cópia feita na aplicação",
                value: formatBackupDate(system.backups_recentes?.[0]?.created_at),
              },
            ]}
          />
        </Panel>
      ) : null}
    </DashboardPage>
  );
}
