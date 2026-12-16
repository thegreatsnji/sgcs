import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { LabReportSheet } from "@/components/print/LabReportSheet";
import { Button, Card, EmptyState, ErrorState, LoadingState } from "@/design-system";
import { LaboratorySubNav } from "@/features/laboratory/components/LaboratorySubNav";
import { laboratoryResultsService } from "@/services/laboratory";
import type { LaboratoryResult } from "@/types/laboratoryResult";
import { soData } from "@/utils/date";

const diaDoPedido = (r: LaboratoryResult) => (r.data_pedido ? soData(r.data_pedido) : "—");

/** Folha única do utente: junta os exames validados (um pedido por exame) num só documento. */
export function ResultSheetPage() {
  const [params] = useSearchParams();
  const pacienteId = Number(params.get("paciente")) || null;
  const origemId = Number(params.get("resultado")) || null;
  const [escolha, setEscolha] = useState<Set<number> | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["laboratory-result-sheet", pacienteId],
    queryFn: () => laboratoryResultsService.list({ paciente: pacienteId!, page_size: 100 }),
    enabled: pacienteId != null,
  });

  if (pacienteId == null) return <ErrorState message="Utente inválido." />;
  if (isError) return <ErrorState message="Erro ao carregar os resultados." onRetry={() => void refetch()} />;
  if (isLoading || !data) return <LoadingState message="A carregar resultados..." />;

  // Nunca imprimir valores por validar nem em correcção.
  const imprimiveis = data.results.filter(
    (r) => (r.estado === "VALIDADO" || r.estado === "ENTREGUE") && !r.em_correccao,
  );
  const porValidar = data.results.length - imprimiveis.length;

  // À partida: os exames pedidos no mesmo dia do resultado aberto (ou do mais recente).
  const base = imprimiveis.find((r) => r.id === origemId) ?? imprimiveis[0];
  const inicial = new Set(
    imprimiveis.filter((r) => base && diaDoPedido(r) === diaDoPedido(base)).map((r) => r.id),
  );
  const marcados = escolha ?? inicial;
  const seleccionados = imprimiveis.filter((r) => marcados.has(r.id));

  const alternar = (id: number) => {
    const nova = new Set(marcados);
    if (!nova.delete(id)) nova.add(id);
    setEscolha(nova);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-6 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Folha de Resultados</h1>
            <p className="mt-1 text-slate-500">Todos os exames do utente num só documento.</p>
          </div>
          <div className="flex gap-2">
            {origemId ? (
              <Link to={`/laboratory/results/${origemId}`}>
                <Button variant="ghost">Voltar</Button>
              </Link>
            ) : null}
            <Button onClick={() => window.print()} disabled={seleccionados.length === 0}>
              Imprimir
            </Button>
          </div>
        </div>
        <LaboratorySubNav />

        {imprimiveis.length > 0 && (
          <Card title="Exames a incluir">
            <ul className="divide-y divide-slate-100">
              {imprimiveis.map((r) => (
                <li key={r.id}>
                  <label className="flex cursor-pointer items-center gap-3 py-2 text-sm">
                    <input type="checkbox" checked={marcados.has(r.id)} onChange={() => alternar(r.id)} />
                    <span className="font-medium text-slate-900">
                      {(r.exames_nomes ?? []).join(", ") || r.numero_pedido}
                    </span>
                    <span className="text-slate-500">
                      {diaDoPedido(r)} · {r.numero_pedido}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {porValidar > 0 && (
              <p className="mt-3 text-sm text-amber-700">
                {porValidar === 1
                  ? "1 resultado ainda por validar não aparece aqui."
                  : `${porValidar} resultados ainda por validar não aparecem aqui.`}
              </p>
            )}
          </Card>
        )}
      </div>

      {seleccionados.length > 0 ? (
        <LabReportSheet results={seleccionados} />
      ) : (
        <div className="print:hidden">
          <EmptyState
            title={imprimiveis.length ? "Nenhum exame escolhido" : "Sem resultados validados"}
            description={
              imprimiveis.length
                ? "Escolha pelo menos um exame para a folha."
                : "A folha só inclui resultados já validados pelo laboratório."
            }
          />
        </div>
      )}
    </div>
  );
}
