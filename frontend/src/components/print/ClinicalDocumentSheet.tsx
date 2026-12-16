import type { ReactNode } from "react";

import { RECEIPT_BRANDING } from "@/features/billing/constants/receiptBranding";
import type { DocumentoClinicoBase, MedicamentoPrescrito } from "@/types/doctors";
import { soData } from "@/utils/date";

/** Texto seguro dentro de `content` no CSS. */
const texto = (t: string) => JSON.stringify(t.replace(/[\r\n<>\\]/g, " "));

/** Documento A4 entregue ao utente: cabeçalho da clínica, utente, conteúdo e assinatura do médico. */
export function ClinicalDocumentSheet({
  titulo,
  data,
  children,
}: {
  titulo: string;
  data: DocumentoClinicoBase;
  children: ReactNode;
}) {
  const { clinica, paciente, medico } = data;
  const contactos = [clinica.morada, clinica.telefone && `Tel. ${clinica.telefone}`, clinica.email]
    .filter(Boolean)
    .join(" · ");
  // Nome e página em todas as folhas, para não se misturarem folhas de utentes.
  const rodape = `@media print { @page {
    @bottom-left { content: ${texto(`${paciente.nome} · ${paciente.numero_processo}`)}; font: 8pt sans-serif; color: #475569; }
    @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 8pt sans-serif; color: #475569; }
  } }`;

  return (
    <>
      <style>{rodape}</style>
      <article className="print-document force-light rounded-lg border border-slate-200 bg-white p-5 text-[14px] leading-relaxed text-slate-900 sm:p-10">
        <header className="flex items-center justify-between gap-4 border-b-2 border-slate-800 pb-4">
          <img src={RECEIPT_BRANDING.clinicLogo} alt="" className="h-14 w-auto object-contain sm:h-20" />
          <div className="min-w-0 text-center">
            <p className="text-[11px] font-semibold tracking-wide">REPÚBLICA DA GUINÉ-BISSAU</p>
            <p className="text-[11px] tracking-wide">MINISTÉRIO DA SAÚDE PÚBLICA</p>
            <p className="mt-1 text-lg font-bold tracking-wide">{clinica.nome.toUpperCase()}</p>
            {contactos ? <p className="text-[11px] text-slate-600">{contactos}</p> : null}
            {clinica.nif ? <p className="text-[11px] text-slate-600">NIF {clinica.nif}</p> : null}
          </div>
          <img src={RECEIPT_BRANDING.nationalEmblem} alt="" className="h-14 w-auto object-contain sm:h-20" />
        </header>

        <h1 className="mt-6 text-center text-2xl font-bold">{titulo}</h1>

        <dl className="mt-5 grid gap-x-8 gap-y-1 border-b border-slate-300 pb-4 sm:grid-cols-2 print:grid-cols-2">
          <Campo label="Nome" value={paciente.nome} />
          <Campo label="N.º de processo" value={paciente.numero_processo} />
          <Campo
            label="Idade / sexo"
            value={[paciente.idade != null ? `${paciente.idade} anos` : "", paciente.sexo].filter(Boolean).join(" · ")}
          />
          <Campo label="Data" value={soData(data.data)} />
        </dl>

        {children}

        <footer className="print-signature-block mt-16 print:mt-14 flex flex-wrap items-end justify-between gap-8">
          <p className="text-xs text-slate-600">Consulta {data.consulta_numero}</p>
          <div className="w-72 max-w-full text-center">
            <div className="border-b border-slate-700" />
            <p className="mt-1 font-semibold">{medico.nome}</p>
            <p className="text-xs text-slate-600">
              {[medico.especialidade || "Médico(a)", medico.numero_profissional && `N.º ${medico.numero_profissional}`]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="text-xs text-slate-600">Assinatura e carimbo</p>
          </div>
        </footer>
      </article>
    </>
  );
}

function Campo({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="inline text-slate-600">{label}: </dt>
      <dd className="inline font-medium">{value || "—"}</dd>
    </div>
  );
}

export function Seccao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="mt-5 break-inside-avoid print:mt-3">
      <h2 className="font-bold">{titulo}</h2>
      <div className="whitespace-pre-line">{children}</div>
    </section>
  );
}

/** Um medicamento por bloco, escrito para o utente e a farmácia lerem. */
export function ListaMedicamentos({ medicamentos }: { medicamentos: MedicamentoPrescrito[] }) {
  return (
    <ol className="divide-y divide-slate-200">
      {medicamentos.map((m, i) => (
        <li key={i} className="flex break-inside-avoid gap-3 py-3 print:py-2">
          <span className="font-bold tabular-nums">{i + 1}.</span>
          <div className="min-w-0">
            <p className="text-base font-bold">
              {[m.nome, m.dosagem, m.forma_farmaceutica].filter(Boolean).join(" · ")}
            </p>
            <p>
              Como usar: {m.frequencia}
              {m.via ? ` · via ${m.via}` : ""}
            </p>
            <p>Duração: {m.duracao}</p>
            {m.posologia ? <p className="whitespace-pre-line">{m.posologia}</p> : null}
            {m.observacoes ? <p className="whitespace-pre-line">{m.observacoes}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
