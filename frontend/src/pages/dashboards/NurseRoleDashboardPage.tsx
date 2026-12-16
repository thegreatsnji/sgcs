import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import {
  ActionLink,
  ActionNotice,
  DashboardHeader,
  DashboardPage,
  GridSkeleton,
  MetricGrid,
  Panel,
} from "@/components/dashboards/DashboardKit";
import { toneIf } from "@/components/dashboards/metrics";
import { Badge, ErrorState } from "@/design-system";
import { TriageWaitingPanel } from "@/features/reception/components/TriageWaitingPanel";
import { usePermissions } from "@/hooks/usePermissions";
import { pharmacyService } from "@/services/pharmacy/pharmacy.service";

const STATUS: Record<string, { label: string; variant: "warning" | "danger" }> = {
  STOCK_BAIXO: { label: "Stock baixo", variant: "warning" },
  SEM_STOCK: { label: "Sem stock", variant: "danger" },
  PROXIMO_DA_VALIDADE: { label: "Próximo da validade", variant: "warning" },
  EXPIRADO: { label: "Expirado", variant: "danger" },
};

export function NurseRoleDashboardPage() {
  const { hasPermission } = usePermissions();
  const canTriage = hasPermission("reception.create");
  const canStock = hasPermission("pharmacy.view") || hasPermission("stock.view");

  const { data, isError, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["stock-urgencia-dash-nurse"],
    queryFn: pharmacyService.dashboard,
    enabled: canStock,
    refetchInterval: 60_000,
  });

  const attention = data?.precisa_atencao ?? [];

  return (
    <DashboardPage>
      <DashboardHeader
        title="Painel de enfermagem"
        subtitle={
          canTriage
            ? "Registe sinais vitais e prioridade; a Receção trata o pagamento e o encaminhamento."
            : undefined
        }
        actions={
          <>
            <ActionLink to="/patients">Pacientes</ActionLink>
            {canTriage ? (
              <ActionLink to="/nursing/triage" variant="primary">
                Nova triagem
              </ActionLink>
            ) : null}
          </>
        }
      />

      {canTriage ? <TriageWaitingPanel primary triageUrl={(id) => `/nursing/triage?paciente=${id}`} /> : null}

      {data && data.por_confirmar > 0 ? (
        <ActionNotice to="/stock?estado=POR_CONFIRMAR" action="Contar agora">
          {data.por_confirmar === 1
            ? "1 item do stock ainda não foi contado."
            : `${data.por_confirmar} itens do stock ainda não foram contados.`}
        </ActionNotice>
      ) : null}

      {canStock ? (
        isError && !data ? (
          <ErrorState message="Não foi possível carregar o stock de urgência." onRetry={() => void refetch()} />
        ) : (
          <Panel
            title="Stock de urgência"
            description={isError && dataUpdatedAt > 0 ? "Sem ligação; os números podem estar desactualizados." : undefined}
            links={[{ to: "/stock", label: "Ver stock" }]}
          >
            {data ? (
              <MetricGrid
                columns={4}
                metrics={[
                  {
                    label: "Stock baixo",
                    value: data.stock_baixo,
                    hint: "Abaixo do mínimo",
                    tone: toneIf(data.stock_baixo, "warning"),
                    to: "/stock?estado=STOCK_BAIXO",
                  },
                  {
                    label: "Sem stock",
                    value: data.sem_stock,
                    hint: "Em ruptura",
                    tone: toneIf(data.sem_stock, "danger"),
                    to: "/stock?estado=SEM_STOCK",
                  },
                  {
                    label: "Próximos da validade",
                    value: data.proximos_validade,
                    hint: "Nos próximos 30 dias",
                    tone: toneIf(data.proximos_validade, "warning"),
                    to: "/stock?estado=PROXIMO_DA_VALIDADE",
                  },
                  {
                    label: "Expirados",
                    value: data.expirados,
                    hint: "Não utilizar",
                    tone: toneIf(data.expirados, "danger"),
                    to: "/stock?estado=EXPIRADO",
                  },
                ]}
              />
            ) : (
              <GridSkeleton columns={4} />
            )}
          </Panel>
        )
      ) : null}

      {attention.length > 0 ? (
        <Panel title="Itens a acompanhar">
          <ul className="divide-y divide-border">
            {attention.slice(0, 8).map((item) => (
              <li key={item.id}>
                <Link
                  to={`/stock?estado=${encodeURIComponent(item.estado)}`}
                  className="flex items-center justify-between gap-4 px-5 py-3 transition-colors hover:bg-surface-muted focus-ring"
                >
                  <span className="min-w-0 text-sm font-medium text-text">{item.nome}</span>
                  <Badge variant={STATUS[item.estado]?.variant ?? "default"} className="shrink-0">
                    {STATUS[item.estado]?.label ?? item.estado}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </DashboardPage>
  );
}
