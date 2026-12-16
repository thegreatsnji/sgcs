import { Button } from "@/design-system";
import { INTERPRETACAO_COLORS, INTERPRETACAO_LABELS } from "@/constants/laboratoryResults";
import type { ParametroResultado } from "@/types/laboratoryResult";
import { interpretar } from "@/utils/labReference";

const emptyRow = (): ParametroResultado => ({
  nome: "",
  valor: "",
  unidade: "",
  valor_minimo: "",
  valor_maximo: "",
  referencia: "",
  interpretacao: "NAO_AVALIADO",
});

interface ParametroEditorProps {
  value: ParametroResultado[];
  onChange: (rows: ParametroResultado[]) => void;
  disabled?: boolean;
}

export function ParametroEditor({ value, onChange, disabled }: ParametroEditorProps) {
  const rows = value.length ? value : [emptyRow()];

  const update = (index: number, field: keyof ParametroResultado, val: string) => {
    const next = rows.map((row, i) => {
      if (i !== index) return row;
      const updated = { ...row, [field]: val };
      return { ...updated, interpretacao: interpretar(updated.valor, updated) };
    });
    onChange(next);
  };

  const addRow = () => onChange([...rows, emptyRow()]);
  const removeRow = (index: number) => onChange(rows.filter((_, i) => i !== index));

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-surface shadow-sm">
      <div className="border-b border-slate-100 px-5 py-4">
        <h3 className="text-sm font-semibold text-slate-900">Parâmetros analíticos</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Introduza o valor. A referência pode ter um ou dois limites, ou um texto esperado.
        </p>
      </div>
      <datalist id="lab-respostas-qualitativas">
        <option value="Negativo" />
        <option value="Positivo" />
        <option value="Indeterminado" />
      </datalist>

      <div className="overflow-x-auto p-4">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              <th className="pb-3 pr-3">Parâmetro</th>
              <th className="pb-3 pr-3">Valor</th>
              <th className="pb-3 pr-3">Unidade</th>
              <th className="pb-3 pr-3">Referência</th>
              <th className="pb-3 pr-3">Interpretação</th>
              <th className="pb-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {rows.map((row, index) => {
              const interp = row.interpretacao || "NAO_AVALIADO";
              const colorClass = INTERPRETACAO_COLORS[interp] ?? INTERPRETACAO_COLORS.NAO_AVALIADO;
              // Teste qualitativo (espera-se um texto): sugerir as respostas habituais.
              const qualitativo = Boolean(row.referencia) && !row.valor_minimo && !row.valor_maximo;
              return (
                <tr key={index} className="group">
                  <td className="py-2 pr-3">
                    <input
                      className="w-full min-w-[190px] rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:border-primary-300 focus:ring-1 focus:ring-primary-100 focus:outline-none"
                      placeholder="Nome"
                      value={row.nome}
                      disabled={disabled}
                      onChange={(e) => update(index, "nome", e.target.value)}
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <input
                      className="w-full min-w-[80px] rounded-lg border border-slate-200 px-2.5 py-2 text-sm font-medium focus:border-primary-300 focus:ring-1 focus:ring-primary-100 focus:outline-none"
                      placeholder={qualitativo ? "Negativo / Positivo" : "0.0"}
                      list={qualitativo ? "lab-respostas-qualitativas" : undefined}
                      aria-label={`Valor de ${row.nome || "parâmetro"}`}
                      value={row.valor}
                      disabled={disabled}
                      onChange={(e) => update(index, "valor", e.target.value)}
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <input
                      className="w-full min-w-[84px] rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:border-primary-300 focus:ring-1 focus:ring-primary-100 focus:outline-none"
                      placeholder="g/L"
                      value={row.unidade}
                      disabled={disabled}
                      onChange={(e) => update(index, "unidade", e.target.value)}
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-1">
                      <input
                        className="w-16 rounded-lg border border-slate-200 px-2 py-2 text-xs focus:border-primary-300 focus:outline-none"
                        placeholder="Mín"
                        value={row.valor_minimo}
                        disabled={disabled}
                        onChange={(e) => update(index, "valor_minimo", e.target.value)}
                      />
                      <span className="text-slate-300 dark:text-slate-500">–</span>
                      <input
                        className="w-16 rounded-lg border border-slate-200 px-2 py-2 text-xs focus:border-primary-300 focus:outline-none"
                        placeholder="Máx"
                        value={row.valor_maximo}
                        disabled={disabled}
                        onChange={(e) => update(index, "valor_maximo", e.target.value)}
                      />
                    </div>
                    {!row.valor_minimo && !row.valor_maximo && (
                      <input
                        className="mt-1 w-full min-w-[136px] rounded-lg border border-slate-200 px-2 py-2 text-xs focus:border-primary-300 focus:outline-none"
                        placeholder="ou texto: Negativo"
                        aria-label={`Resultado esperado de ${row.nome || "parâmetro"}`}
                        maxLength={60}
                        value={row.referencia ?? ""}
                        disabled={disabled}
                        onChange={(e) => update(index, "referencia", e.target.value)}
                      />
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    {row.valor ? (
                      <span
                        className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${colorClass}`}
                      >
                        {INTERPRETACAO_LABELS[interp] ?? interp}
                      </span>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="py-2">
                    {!disabled && (
                      <Button type="button" variant="ghost" size="sm" onClick={() => removeRow(index)}>
                        ×
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!disabled && (
        <div className="border-t border-slate-100 px-5 py-3">
          <Button type="button" variant="secondary" size="sm" onClick={addRow}>
            + Adicionar parâmetro
          </Button>
        </div>
      )}
    </div>
  );
}
