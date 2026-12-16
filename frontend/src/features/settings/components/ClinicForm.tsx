import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button, ErrorState, LoadingState, useToast } from "@/design-system";
import { settingsService } from "@/services/settings/settings.service";
import type { ClinicProfile } from "@/types/settings";
import { getApiErrorMessage } from "@/utils/api-error";

const FIELDS: Array<{ name: keyof ClinicProfile; label: string; type?: string; wide?: boolean; max: number }> = [
  { name: "nome", label: "Nome da clínica", max: 200 },
  { name: "nif", label: "NIF", max: 30 },
  { name: "morada", label: "Morada (rua, bairro)", wide: true, max: 255 },
  { name: "cidade", label: "Cidade", max: 100 },
  { name: "email", label: "E-mail", type: "email", max: 254 },
  { name: "telefone", label: "Telefone", type: "tel", max: 30 },
  { name: "telemovel", label: "Telemóvel", type: "tel", max: 30 },
  { name: "mensagem_rodape", label: "Mensagem no fim do recibo", wide: true, max: 200 },
];

export function ClinicForm() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["settings-clinic"],
    queryFn: settingsService.getClinic,
  });
  const mutation = useMutation({
    mutationFn: settingsService.updateClinic,
    onSuccess: () => {
      showToast("Dados da clínica guardados.", "success");
      void queryClient.invalidateQueries({ queryKey: ["settings-clinic"] });
      void queryClient.invalidateQueries({ queryKey: ["receipt-print"] });
    },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  if (isLoading) return <LoadingState />;
  if (!data) {
    return <ErrorState message="Não foi possível carregar os dados da clínica." onRetry={() => void refetch()} />;
  }

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        mutation.mutate(
          Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v).trim()])) as never,
        );
      }}
    >
      <p className="text-sm text-text-muted sm:col-span-2">
        Estes dados saem no topo dos recibos. Os campos vazios não são impressos.
      </p>
      {FIELDS.map((f) => (
        <label key={f.name} className={`block text-sm text-text-muted ${f.wide ? "sm:col-span-2" : ""}`}>
          <span className="mb-1 block">{f.label}</span>
          <input
            name={f.name}
            type={f.type ?? "text"}
            maxLength={f.max}
            required={f.name === "nome"}
            defaultValue={String(data[f.name] ?? "")}
            className="w-full rounded border border-border bg-surface px-3 py-2 text-sm text-text"
          />
        </label>
      ))}
      <div className="sm:col-span-2">
        <Button type="submit" variant="primary" disabled={mutation.isPending}>
          {mutation.isPending ? "A guardar…" : "Guardar"}
        </Button>
      </div>
    </form>
  );
}
