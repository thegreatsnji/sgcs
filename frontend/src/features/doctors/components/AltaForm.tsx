import { useState } from "react";

import { Button } from "@/design-system";
import type { AltaMedica } from "@/types/doctors";

interface AltaFormProps {
  consultaId?: number;
  initial?: AltaMedica | null;
  onSubmit: (values: {
    consulta_id: number;
    motivo: string;
    condicao: string;
    recomendacoes?: string;
    medicacao?: string;
    seguimento?: string;
    restricoes?: string;
  }) => void;
  isPending?: boolean;
}

export function AltaForm({ consultaId: consultaIdProp, initial, onSubmit, isPending }: AltaFormProps) {
  const [consultaId, setConsultaId] = useState(consultaIdProp != null ? String(consultaIdProp) : "");
  const [motivo, setMotivo] = useState(initial?.motivo ?? "");
  const [condicao, setCondicao] = useState(initial?.condicao ?? "");
  const [recomendacoes, setRecomendacoes] = useState(initial?.recomendacoes ?? "");
  const [medicacao, setMedicacao] = useState(initial?.medicacao ?? "");
  const [seguimento, setSeguimento] = useState(initial?.seguimento ?? "");
  const [restricoes, setRestricoes] = useState(initial?.restricoes ?? "");

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          consulta_id: Number(consultaId),
          motivo,
          condicao,
          recomendacoes,
          medicacao,
          seguimento,
          restricoes,
        });
      }}
    >
      {consultaIdProp == null ? (
        <div>
          <label className="mb-1 block text-sm text-slate-600">ID da consulta</label>
          <input
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
            value={consultaId}
            onChange={(e) => setConsultaId(e.target.value)}
            required
          />
        </div>
      ) : null}
      <div className="sm:col-span-2">
        <label className="mb-1 block text-sm text-slate-600">Condição do utente à saída</label>
        <input
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          value={condicao}
          onChange={(e) => setCondicao(e.target.value)}
          required
        />
      </div>
      <div className="sm:col-span-2">
        <label className="mb-1 block text-sm text-slate-600">Motivo da alta</label>
        <textarea
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          rows={2}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          required
        />
      </div>
      <div className="sm:col-span-2">
        <label className="mb-1 block text-sm text-slate-600">Recomendações</label>
        <textarea
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          rows={2}
          value={recomendacoes}
          onChange={(e) => setRecomendacoes(e.target.value)}
        />
      </div>
      <div>
        <label className="mb-1 block text-sm text-slate-600">Medicação de alta</label>
        <textarea
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          rows={2}
          value={medicacao}
          onChange={(e) => setMedicacao(e.target.value)}
        />
      </div>
      <div>
        <label className="mb-1 block text-sm text-slate-600">Seguimento</label>
        <textarea
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          rows={2}
          value={seguimento}
          onChange={(e) => setSeguimento(e.target.value)}
        />
      </div>
      <div className="sm:col-span-2">
        <label className="mb-1 block text-sm text-slate-600">Restrições</label>
        <textarea
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          rows={2}
          value={restricoes}
          onChange={(e) => setRestricoes(e.target.value)}
        />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" variant="primary" disabled={isPending}>
          {isPending ? "A guardar…" : initial ? "Actualizar alta" : "Dar alta"}
        </Button>
      </div>
    </form>
  );
}
