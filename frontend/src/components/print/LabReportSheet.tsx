import { RECEIPT_BRANDING } from "@/features/billing/constants/receiptBranding";
import type { LaboratoryResult, ParametroResultado } from "@/types/laboratoryResult";
import { soData } from "@/utils/date";
import { formatReferencia } from "@/utils/labReference";

/** Ordem das secções, igual à do impresso da clínica. */
const ORDEM_SECCOES = [
  "HEMATOLOGIA",
  "BIOQUIMICA",
  "COAGULACAO",
  "IMUNOLOGIA",
  "HORMONAS",
  "URINA",
  "PARASITOLOGIA",
  "MICROBIOLOGIA",
  "GERAL",
];

/** Marca impressa: letra e negrito, para se perceber também a preto e branco. */
const MARCAS: Record<string, string> = {
  ALTO: "Alto ↑",
  BAIXO: "Baixo ↓",
  CRITICO: "Crítico !",
  ALTERADO: "Alterado *",
};

function unicos(valores: Array<string | null | undefined>): string {
  return [...new Set(valores.filter(Boolean))].join(", ");
}

function Campo({ label, value }: { label: string; value?: string | null }) {
  return (
    <p>
      <span className="text-slate-500">{label}:</span>{" "}
      <span className="font-medium text-slate-900">{value || "—"}</span>
    </p>
  );
}

function Linha({ p }: { p: ParametroResultado }) {
  const marca = MARCAS[p.interpretacao];
  return (
    <tr className="break-inside-avoid border-b border-slate-200">
      <td className="py-px pr-2">{p.nome}</td>
      <td className={`py-px pr-2 ${marca ? "font-bold" : "font-medium"}`}>{p.valor}</td>
      <td className="py-px pr-2 text-slate-600">{p.unidade}</td>
      <td className="py-px pr-2 text-slate-600">{formatReferencia(p)}</td>
      <td className="py-px font-bold">{marca ?? ""}</td>
    </tr>
  );
}

interface LabReportSheetProps {
  /** Resultados validados do mesmo utente; cada pedido traz um exame. */
  results: LaboratoryResult[];
}

/** Folha de resultados da clínica: um só documento, organizado por secções. */
export function LabReportSheet({ results }: LabReportSheetProps) {
  const primeiro = results[0];
  if (!primeiro) return null;

  const seccoes = ORDEM_SECCOES.map((codigo) => ({
    codigo,
    resultados: results
      .filter((r) => (ORDEM_SECCOES.includes(r.categoria ?? "") ? r.categoria : "GERAL") === codigo)
      .sort((a, b) => a.numero_pedido.localeCompare(b.numero_pedido)),
  })).filter((s) => s.resultados.length > 0);

  const texto = (t: string) => JSON.stringify(t.replace(/[\r\n<>\\]/g, " "));
  const rodape = `@media print { @page {
    @bottom-left { content: ${texto([primeiro.paciente_nome, primeiro.paciente_codigo].filter(Boolean).join(" · "))}; font: 8pt sans-serif; color: #475569; }
    @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 8pt sans-serif; color: #475569; }
  } }`;

  const notas = results.filter((r) => r.conclusao || r.observacoes);
  const menor = primeiro.paciente_idade != null && primeiro.paciente_idade < 18;

  return (
    <div className="overflow-x-auto print:overflow-visible">
    {/* Nome e página em todas as folhas, para não se misturarem folhas de utentes. */}
    <style>{rodape}</style>
    <article className="print-document lab-report min-w-[640px] print:min-w-0 rounded-lg border border-slate-200 bg-white p-8 text-[12px] leading-snug text-slate-900">
      <header className="flex items-center justify-between gap-4 border-b-2 border-slate-800 pb-3">
        <img src={RECEIPT_BRANDING.clinicLogo} alt="" className="h-16 w-auto object-contain" />
        <div className="text-center">
          <p className="text-[10px] font-semibold tracking-wide">REPÚBLICA DA GUINÉ-BISSAU</p>
          <p className="text-[10px] tracking-wide">MINISTÉRIO DA SAÚDE PÚBLICA</p>
          <p className="mt-1 text-base font-bold tracking-wide">CLÍNICA SAUVIDA</p>
          <h1 className="text-sm font-semibold">Resultados de Laboratório</h1>
        </div>
        <img src={RECEIPT_BRANDING.nationalEmblem} alt="" className="h-16 w-auto object-contain" />
      </header>

      <section className="grid grid-cols-2 gap-x-8 gap-y-0.5 border-b border-slate-300 py-3">
        <Campo label="Nome" value={primeiro.paciente_nome} />
        <Campo label="N.º de processo" value={primeiro.paciente_codigo} />
        <Campo
          label="Sexo / idade"
          value={[
            primeiro.paciente_sexo_label,
            primeiro.paciente_idade != null ? `${primeiro.paciente_idade} anos` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <Campo label="Telefone" value={primeiro.paciente_telefone} />
        <Campo
          label="Médico"
          value={unicos(results.map((r) => r.medico_nome || r.medico_externo))}
        />
        <Campo
          label="Data do pedido"
          value={unicos(results.map((r) => (r.data_pedido ? soData(r.data_pedido) : null)))}
        />
        <div className="col-span-2 text-[10px]">
          <Campo label="Pedido(s)" value={unicos(results.map((r) => r.numero_pedido).sort())} />
        </div>
      </section>

      {seccoes.map((seccao) => (
        <section key={seccao.codigo} className="mt-2">
          <table className="w-full table-fixed border-collapse text-left">
            <colgroup>
              <col className="w-[36%]" />
              <col className="w-[20%]" />
              <col className="w-[13%]" />
              <col className="w-[18%]" />
              <col className="w-[13%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-slate-400 bg-slate-100 text-[10px] text-slate-600">
                <th className="py-1 pr-2 pl-1 text-[11px] font-bold tracking-wider text-slate-900 uppercase">
                  {seccao.resultados[0].categoria_label ?? "Geral"}
                </th>
                <th className="py-1 pr-2 font-semibold">Resultado</th>
                <th className="py-1 pr-2 font-semibold">Unidade</th>
                <th className="py-1 pr-2 font-semibold">Referência</th>
                <th className="py-1 font-semibold">Avaliação</th>
              </tr>
            </thead>
            {seccao.resultados.map((r) => {
              const exame = (r.exames_nomes ?? []).join(", ");
              return (
                <tbody key={r.id}>
                  {r.parametros.length !== 1 && (
                    <tr>
                      <td colSpan={5} className="pt-1.5 pb-0.5 font-semibold">
                        {exame || r.numero_pedido}
                        {r.parametros.length === 0 && (
                          <span className="font-normal text-slate-600"> — ver conclusão</span>
                        )}
                      </td>
                    </tr>
                  )}
                  {r.parametros.map((p, i) => (
                    <Linha key={p.id ?? i} p={p} />
                  ))}
                </tbody>
              );
            })}
          </table>
        </section>
      ))}

      {notas.length > 0 && (
        <section className="mt-4 space-y-1">
          <h2 className="text-[11px] font-bold tracking-wider uppercase">Conclusão e observações</h2>
          {notas.map((r) => (
            <p key={r.id} className="whitespace-pre-line">
              <span className="font-semibold">{(r.exames_nomes ?? []).join(", ") || r.numero_pedido}:</span>{" "}
              {[r.conclusao, r.observacoes].filter(Boolean).join(" — ")}
            </p>
          ))}
        </section>
      )}

      <p className="mt-3 text-[10px] text-slate-600">
        Só são avaliados os valores com referência definida pelo laboratório.
        {menor ? " Os valores de referência são de adultos; em menores, a interpretação cabe ao médico." : ""}
      </p>

      <footer className="print-signature-block mt-8 flex items-end justify-between gap-8">
        <div>
          <p>
            Bissau,{" "}
            {unicos(results.map((r) => (r.data_validacao ? soData(r.data_validacao) : null))) || "—"}
          </p>
          <p className="text-[10px] text-slate-600">
            Validado por: {unicos(results.map((r) => r.validado_por_nome)) || "—"}
          </p>
        </div>
        <div className="w-64 text-center">
          <div className="border-b border-slate-700" />
          <p className="mt-1 font-semibold">{unicos(results.map((r) => r.responsavel_nome))}</p>
          <p className="text-[10px] text-slate-600">Técnico de Laboratório</p>
        </div>
      </footer>
    </article>
    </div>
  );
}
