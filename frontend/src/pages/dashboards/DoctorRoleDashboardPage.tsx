import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import {
  ActionLink,
  DashboardHeader,
  DashboardPage,
  GridSkeleton,
  MetricGrid,
  Panel,
  PanelNote,
  RowsSkeleton,
  TextLink,
} from "@/components/dashboards/DashboardKit";
import { toneIf } from "@/components/dashboards/metrics";
import { APPOINTMENT_STATUS_LABELS } from "@/constants/appointments";
import { Badge, Button, ErrorState } from "@/design-system";
import { PaymentStatusBadge } from "@/features/appointments/components/PaymentStatusBadge";
import { usePermissions } from "@/hooks/usePermissions";
import { appointmentsService } from "@/services/appointments/appointments.service";
import { laboratoryService } from "@/services/laboratory";
import { formatDisplayDateTime } from "@/utils/date";

export function DoctorRoleDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const { data, isError, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["consultas-dashboard"],
    queryFn: appointmentsService.getDashboard,
    refetchInterval: 20_000,
  });

  const { data: lab } = useQuery({
    queryKey: ["laboratory-dashboard"],
    queryFn: laboratoryService.getDashboard,
    enabled: hasPermission("laboratory.view"),
    refetchInterval: 30_000,
  });

  const startMutation = useMutation({
    mutationFn: (id: number) => appointmentsService.start(id),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ["consultas-dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["consultation-queue"] });
      navigate(`/consultations/${updated.id}`);
    },
    onError: (_error, id) => {
      navigate(`/consultations/${id}`);
    },
  });

  const header = (
    <DashboardHeader
      title="Painel médico"
      updatedAt={dataUpdatedAt}
      stale={isError}
      actions={
        <ActionLink to="/consultations/queue" variant="primary">
          Fila de consultas
        </ActionLink>
      }
    />
  );

  if (!data) {
    return (
      <DashboardPage>
        {header}
        {isError ? (
          <ErrorState message="Não foi possível carregar o painel médico." onRetry={() => void refetch()} />
        ) : (
          <>
            <Panel title="Próximo paciente">
              <RowsSkeleton />
            </Panel>
            <Panel title="Hoje">
              <GridSkeleton columns={4} />
            </Panel>
          </>
        )}
      </DashboardPage>
    );
  }

  const { indicadores, proxima_consulta: proxima } = data;
  const fila = data.queue_preview ?? [];
  const porConcluir = data.consultas_por_concluir ?? [];
  const porValidar = lab?.resultados?.resultados_pendentes;

  return (
    <DashboardPage>
      {header}

      <Panel title="Próximo paciente">
        {proxima ? (
          <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xl font-semibold text-text">{proxima.patient}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted tabular-nums">
                {formatDisplayDateTime(proxima.scheduled_at)}
                <span>{proxima.appointment_number}</span>
                {proxima.doctor ? <span>Médico: {proxima.doctor}</span> : null}
                <PaymentStatusBadge status={proxima.pagamento_hoje} />
              </p>
            </div>
            <Button size="lg" disabled={startMutation.isPending} onClick={() => startMutation.mutate(proxima.id)}>
              Atender agora
            </Button>
          </div>
        ) : (
          <PanelNote>Nenhum paciente na fila neste momento.</PanelNote>
        )}
      </Panel>

      <Panel title="Hoje">
        <MetricGrid
          columns={porValidar === undefined ? 4 : 5}
          metrics={[
            { label: "Pacientes hoje", value: indicadores.consultas_do_dia, hint: "Consultas agendadas" },
            { label: "Em espera", value: indicadores.consultas_em_espera, hint: "Prontos para consulta" },
            { label: "Em consulta", value: indicadores.consultas_em_curso, hint: "Agora" },
            { label: "Concluídas", value: indicadores.consultas_concluidas },
            // Só para quem tem acesso a este número.
            ...(porValidar === undefined
              ? []
              : [
                  {
                    label: "Resultados por validar",
                    value: porValidar,
                    hint: "Laboratório",
                    tone: toneIf(porValidar, "warning"),
                    to: "/laboratory/results",
                  },
                ]),
          ]}
        />
      </Panel>

      {porConcluir.length > 0 && (
        <Panel
          title="Consultas por concluir"
          description="Ficaram abertas mais de 3 h ou de outro dia. Abra cada uma e clique em «Concluir consulta»."
        >
          <ul className="divide-y divide-border">
            {porConcluir.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3">
                <div>
                  <p className="text-sm font-medium text-text">{c.patient}</p>
                  <p className="mt-0.5 text-xs text-text-muted tabular-nums">
                    {c.appointment_number}
                    {c.started_at ? ` · iniciada ${formatDisplayDateTime(c.started_at)}` : ""}
                    {c.doctor ? ` · ${c.doctor}` : ""}
                  </p>
                </div>
                <TextLink to={`/consultations/${c.id}`}>Abrir e concluir</TextLink>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {fila.length > 0 && (
        <Panel
          title="Consultas em espera"
          description={`${fila.length} na fila`}
          links={[{ to: "/consultations/queue", label: "Ver fila" }]}
        >
          <ul className="divide-y divide-border">
            {fila.slice(0, 8).map((item) => (
              <li
                key={item.id}
                className="grid items-center gap-x-6 gap-y-2 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
              >
                <div>
                  <p className="text-sm font-medium text-text">{item.patient__full_name}</p>
                  <p className="mt-0.5 text-xs text-text-muted tabular-nums">{item.patient__patient_number}</p>
                </div>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge>
                    {APPOINTMENT_STATUS_LABELS[item.status as keyof typeof APPOINTMENT_STATUS_LABELS] ??
                      item.status}
                  </Badge>
                  <PaymentStatusBadge status={item.pagamento_hoje} />
                </span>
                <TextLink to={`/consultations/${item.id}`}>Abrir</TextLink>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </DashboardPage>
  );
}
