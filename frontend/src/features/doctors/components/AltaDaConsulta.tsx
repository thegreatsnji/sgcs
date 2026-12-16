import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Link } from "react-router-dom";

import { Card, ErrorState, LoadingState, useToast } from "@/design-system";
import { AltaForm } from "@/features/doctors/components/AltaForm";
import { doctorsService } from "@/services/doctors";
import { getApiErrorMessage } from "@/utils/api-error";
import { formatDisplayDateTime } from "@/utils/date";

/** Alta médica dentro da consulta. Há uma por consulta: guardar de novo actualiza-a. */
export function AltaDaConsulta({ consultaId, onSaved }: { consultaId: number; onSaved?: () => void }) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const queryKey = ["doctor-discharge", consultaId];
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey,
    queryFn: () => doctorsService.getDischarge(consultaId),
  });
  const mutation = useMutation({
    mutationFn: doctorsService.createDischarge,
    onSuccess: () => {
      showToast("Alta médica guardada.", "success");
      onSaved?.();
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  if (isLoading) return <LoadingState />;
  if (isError) return <ErrorState message="Não foi possível carregar a alta." onRetry={() => void refetch()} />;

  return (
    <Card
      title="Alta médica"
      description={data ? `Emitida em ${formatDisplayDateTime(data.created_at)}. Pode corrigir e guardar de novo.` : undefined}
    >
      <AltaForm
        key={data?.updated_at ?? "nova"}
        consultaId={consultaId}
        initial={data}
        onSubmit={(v) => mutation.mutate(v)}
        isPending={mutation.isPending}
      />
      {data ? (
        <Link
          to={`/discharges/${data.id}/print`}
          target="_blank"
          className="mt-3 inline-block rounded-lg border border-border px-4 py-2 text-sm font-medium text-primary-700 hover:bg-surface-muted focus-ring"
        >
          Imprimir alta
        </Link>
      ) : null}
    </Card>
  );
}
