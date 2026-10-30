import { useState } from "react";

import { Button, Card } from "@/design-system";
import { formatDisplayDateTime } from "@/utils/date";

interface AdendasConsultaProps {
  adendas: Array<{ id: number; texto: string; autor: string | null; created_at: string }>;
  canAdd: boolean;
  isPending: boolean;
  onAdd: (texto: string) => void;
}

/**
 * Consulta concluída: o prontuário fica bloqueado, mas o médico pode acrescentar
 * uma adenda datada e assinada (a consulta original não muda).
 */
export function AdendasConsulta({ adendas, canAdd, isPending, onAdd }: AdendasConsultaProps) {
  const [texto, setTexto] = useState("");

  return (
    <Card
      title="Adendas"
      description="Informação nova ou correcção depois de concluir. A consulta original fica como estava."
      className="mt-4"
    >
      {adendas.length > 0 ? (
        <ul className="mb-4 divide-y divide-slate-100">
          {adendas.map((a) => (
            <li key={a.id} className="py-3 first:pt-0">
              <p className="text-sm whitespace-pre-line text-slate-900">{a.texto}</p>
              <p className="mt-1 text-xs text-slate-500">
                {formatDisplayDateTime(a.created_at)}
                {a.autor ? ` · ${a.autor}` : ""}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-4 text-sm text-slate-500">Sem adendas.</p>
      )}

      {canAdd ? (
        <div className="space-y-2">
          <textarea
            rows={3}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Ex.: utente telefonou — febre cedeu; manter o tratamento."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-primary-300 focus:ring-2 focus:ring-primary-100 focus:outline-none"
          />
          <Button
            size="sm"
            disabled={!texto.trim() || isPending}
            isLoading={isPending}
            onClick={() => {
              onAdd(texto.trim());
              setTexto("");
            }}
          >
            Acrescentar adenda
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
