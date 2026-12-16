import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Link } from "react-router-dom";

import { Badge, Card, ErrorState, LoadingState, useToast } from "@/design-system";
import { MedicamentosTable } from "@/features/doctors/components/MedicamentosTable";
import { doctorsService } from "@/services/doctors";
import { getApiErrorMessage } from "@/utils/api-error";
import { formatDisplayDateTime } from "@/utils/date";

const ESTADO: Record<string, { label: string; variant: "default" | "success" | "warning" }> = {
  RASCUNHO: { label: "Por aprovar", variant: "warning" },
  ACTIVA: { label: "Activa", variant: "success" },
  APROVADA: { label: "Aprovada", variant: "success" },
  CONCLUIDA: { label: "Concluída", variant: "default" },
  CANCELADA: { label: "Cancelada", variant: "default" },
};

/** Prescrições já guardadas nesta consulta, com aprovação. */
export function PrescricoesDaConsulta({ consultaId }: { consultaId: number }) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["doctor-prescriptions", { consulta: consultaId }],
    queryFn: () => doctorsService.listPrescriptions({ consulta: consultaId }),
  });
  const approve = useMutation({
    mutationFn: doctorsService.approvePrescription,
    onSuccess: () => {
      showToast("Prescrição aprovada.", "success");
      void queryClient.invalidateQueries({ queryKey: ["doctor-prescriptions"] });
    },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  if (isLoading) return <LoadingState />;
  if (isError) return <ErrorState message="Não foi possível carregar as prescrições." onRetry={() => void refetch()} />;

  return (
    <Card title="Prescrições desta consulta">
      {data?.results.length ? (
        <ul className="space-y-6">
          {data.results.map((p) => (
            <li key={p.id}>
              <p className="mb-2 flex flex-wrap items-center gap-2 text-sm text-text-muted">
                {formatDisplayDateTime(p.created_at)}
                <Badge variant={ESTADO[p.estado]?.variant ?? "default"}>{ESTADO[p.estado]?.label ?? p.estado}</Badge>
              </p>
              <MedicamentosTable
                medicamentos={p.medicamentos}
                prescricaoId={p.id}
                estadoPrescricao={p.estado}
                onApprove={approve.isPending ? undefined : (id) => approve.mutate(id)}
              />
              {p.estado === "RASCUNHO" ? (
                <p className="mt-2 text-xs text-text-muted">Aprove a prescrição para a poder imprimir.</p>
              ) : p.estado !== "CANCELADA" && p.medicamentos.length > 0 ? (
                <Link
                  to={`/prescriptions/${p.id}/print`}
                  target="_blank"
                  className="mt-3 inline-block rounded-lg border border-border px-4 py-2 text-sm font-medium text-primary-700 hover:bg-surface-muted focus-ring"
                >
                  Imprimir receita
                </Link>
              ) : null}
              {p.observacoes ? <p className="mt-2 text-sm text-text-muted">{p.observacoes}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-text-muted">Ainda não há prescrições nesta consulta.</p>
      )}
    </Card>
  );
}
