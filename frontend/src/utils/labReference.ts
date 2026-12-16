import type { ParametroResultado } from "@/types/laboratoryResult";

/**
 * Pré-visualização da interpretação; o servidor recalcula e guarda a sua.
 * Manter igual a backend/apps/laboratory/services/reference_service.py.
 */

type Referencia = Pick<ParametroResultado, "valor_minimo" | "valor_maximo"> & { referencia?: string };

const NUMERO = /^(<=|>=|<|>|≤|≥)?\s*([+-]?\d+(?:[.,]\d+)?)$/;

const NEGATIVOS = new Set([
  "negativo", "negativa", "neg", "nao reagente", "nao reactivo", "nao reativo",
  "ausente", "ausentes", "ausencia", "nao detectado", "nao detetado",
]);
const POSITIVOS = new Set([
  "positivo", "positiva", "pos", "reagente", "reactivo", "reativo",
  "presente", "presentes", "detectado", "detetado",
]);

function normalizar(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/\s+/)
    .join(" ");
}

function grupo(texto: string): string {
  if (NEGATIVOS.has(texto)) return "negativo";
  if (POSITIVOS.has(texto) || /^\++$/.test(texto)) return "positivo";
  return texto;
}

function numero(texto: string): { sinal: string; v: number } | null {
  const m = NUMERO.exec(texto.trim());
  if (!m) return null;
  const sinal = (m[1] ?? "").replace("≤", "<").replace("≥", ">").slice(0, 1);
  return { sinal, v: Number(m[2].replace(",", ".")) };
}

export function interpretar(valor: string, ref: Referencia): string {
  const texto = normalizar(valor ?? "");
  if (!texto) return "NAO_AVALIADO";

  const minimo = (ref.valor_minimo ?? "").trim();
  const maximo = (ref.valor_maximo ?? "").trim();
  if (minimo || maximo) {
    const lido = numero(valor);
    const lo = minimo ? numero(minimo)?.v : null;
    const hi = maximo ? numero(maximo)?.v : null;
    if (!lido || lo === undefined || hi === undefined) return "NAO_AVALIADO";
    if (lo !== null && hi !== null && lo > hi) return "NAO_AVALIADO";
    const { sinal, v } = lido;
    if (sinal === "<") {
      if (lo !== null) return v <= lo ? "BAIXO" : "NAO_AVALIADO";
      return hi !== null && v <= hi ? "NORMAL" : "NAO_AVALIADO";
    }
    if (sinal === ">") {
      if (hi !== null) return v >= hi ? "ALTO" : "NAO_AVALIADO";
      return lo !== null && v >= lo ? "NORMAL" : "NAO_AVALIADO";
    }
    if (lo !== null && v < lo) return "BAIXO";
    if (hi !== null && v > hi) return "ALTO";
    return "NORMAL";
  }

  const esperado = grupo(normalizar(ref.referencia ?? ""));
  if (!esperado) return "NAO_AVALIADO";
  const obtido = grupo(texto);
  if (obtido === esperado) return "NORMAL";
  const par = new Set([obtido, esperado]);
  return par.has("negativo") && par.has("positivo") ? "ALTERADO" : "NAO_AVALIADO";
}

/** «11 – 16.5», «até 5», «a partir de 4», «Negativo» ou «—». */
export function formatReferencia(ref: Referencia): string {
  const { valor_minimo: min, valor_maximo: max, referencia } = ref;
  if (min && max) return `${min} – ${max}`;
  if (max) return `até ${max}`;
  if (min) return `a partir de ${min}`;
  return referencia || "—";
}
