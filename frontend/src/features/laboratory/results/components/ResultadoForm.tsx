import { useState } from "react";

import { Button } from "@/design-system";
import { ParametroEditor } from "@/features/laboratory/results/components/ParametroEditor";
import {
  InterpretationPanel,
  LabPatientPanel,
  type LabPatientInfo,
} from "@/features/laboratory/results/components/ResultEntryLayout";
import type { ParametroResultado } from "@/types/laboratoryResult";

export interface ResultadoFormValues {
  pedido_laboratorial: number;
  observacoes: string;
  conclusao: string;
  parametros: ParametroResultado[];
}

interface ResultadoFormProps {
  initial?: Partial<ResultadoFormValues>;
  patientInfo?: LabPatientInfo;
  onSubmit: (values: ResultadoFormValues) => void;
  isPending?: boolean;
  disabled?: boolean;
  parametersReadOnly?: boolean;
}

export function ResultadoForm({
  initial,
  patientInfo,
  onSubmit,
  isPending,
  disabled,
  parametersReadOnly = false,
}: ResultadoFormProps) {
  const pedidoId = initial?.pedido_laboratorial ?? 0;
  const [observacoes, setObservacoes] = useState(initial?.observacoes ?? "");
  const [conclusao, setConclusao] = useState(initial?.conclusao ?? "");
  const [parametros, setParametros] = useState<ParametroResultado[]>(initial?.parametros ?? []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      pedido_laboratorial: pedidoId,
      observacoes,
      conclusao,
      parametros: parametros.filter((p) => p.nome && p.valor),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">

      <div className="grid gap-6 xl:grid-cols-[220px_minmax(0,1fr)] 2xl:grid-cols-[240px_minmax(0,1fr)_280px]">
        {patientInfo && (
          <LabPatientPanel patient={patientInfo} />
        )}

        <div className="min-w-0 space-y-4">
          <ParametroEditor value={parametros} onChange={setParametros} disabled={disabled || parametersReadOnly} />
        </div>

        <div className="xl:col-start-2 2xl:col-start-auto">
          <InterpretationPanel
            observacoes={observacoes}
            conclusao={conclusao}
            onObservacoesChange={disabled ? undefined : setObservacoes}
            onConclusaoChange={disabled ? undefined : setConclusao}
            disabled={disabled}
          />
        </div>
      </div>

      {!disabled && (
        <div className="sticky bottom-0 z-10 -mx-4 border-t border-slate-200 bg-surface/95 px-4 py-4 backdrop-blur-md lg:-mx-0 lg:rounded-2xl lg:border lg:shadow-sm">
          <Button type="submit" variant="primary" size="lg" disabled={isPending} isLoading={isPending}>
            Guardar resultado
          </Button>
        </div>
      )}
    </form>
  );
}
