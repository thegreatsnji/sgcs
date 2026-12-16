import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useParams } from "react-router-dom";

import { ClinicalDocumentSheet, ListaMedicamentos, Seccao } from "@/components/print/ClinicalDocumentSheet";
import { Button, ErrorState, LoadingState } from "@/design-system";
import { doctorsService } from "@/services/doctors";
import { getApiErrorMessage } from "@/utils/api-error";
import { soData } from "@/utils/date";

function Moldura({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-6">
      <div className="no-print mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-muted">Confira os dados, imprima e assine. Pode fechar este separador no fim.</p>
        <Button onClick={() => window.print()}>Imprimir</Button>
      </div>
      {children}
    </div>
  );
}

export function PrescriptionPrintPage() {
  const id = Number(useParams().id);
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["prescription-print", id],
    queryFn: () => doctorsService.getPrescriptionPrint(id),
    retry: false,
  });
  if (isError) return <ErrorState message={getApiErrorMessage(error)} onRetry={() => void refetch()} />;
  if (!data) return <LoadingState />;

  return (
    <Moldura>
      <ClinicalDocumentSheet titulo="Receita médica" data={data}>
        {data.alergias.length > 0 ? (
          <p className="mt-4 rounded border-2 border-slate-900 px-3 py-2 font-bold">
            Alergias: {data.alergias.join(", ")}
          </p>
        ) : null}
        <div className="mt-3">
          <ListaMedicamentos medicamentos={data.medicamentos} />
        </div>
        {data.observacoes ? <Seccao titulo="Observações">{data.observacoes}</Seccao> : null}
      </ClinicalDocumentSheet>
    </Moldura>
  );
}

export function DischargePrintPage() {
  const id = Number(useParams().id);
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["discharge-print", id],
    queryFn: () => doctorsService.getDischargePrint(id),
    retry: false,
  });
  if (isError) return <ErrorState message={getApiErrorMessage(error)} onRetry={() => void refetch()} />;
  if (!data) return <LoadingState />;

  return (
    <Moldura>
      <ClinicalDocumentSheet titulo="Nota de alta" data={data}>
        <div className="grid gap-x-8 sm:grid-cols-2 print:grid-cols-2">
          <Seccao titulo="Data da consulta">{soData(data.data_consulta)}</Seccao>
          <Seccao titulo="Condição à saída">{data.condicao}</Seccao>
        </div>
        {data.diagnosticos.length > 0 ? <Seccao titulo="Diagnóstico">{data.diagnosticos.join("\n")}</Seccao> : null}
        <Seccao titulo="Motivo da alta">{data.motivo}</Seccao>
        {data.medicamentos.length > 0 || data.medicacao ? (
          <section className="mt-5">
            <h2 className="font-bold">Medicação</h2>
            <ListaMedicamentos medicamentos={data.medicamentos} />
            {data.medicacao ? <p className="mt-1 whitespace-pre-line">{data.medicacao}</p> : null}
          </section>
        ) : null}
        {data.recomendacoes ? <Seccao titulo="Recomendações">{data.recomendacoes}</Seccao> : null}
        {data.restricoes ? <Seccao titulo="Restrições">{data.restricoes}</Seccao> : null}
        {data.data_retorno || data.seguimento ? (
          <Seccao titulo="Próxima consulta">
            {[data.data_retorno ? data.data_retorno.split("-").reverse().join("/") : "", data.seguimento]
              .filter(Boolean)
              .join("\n")}
          </Seccao>
        ) : null}
      </ClinicalDocumentSheet>
    </Moldura>
  );
}
