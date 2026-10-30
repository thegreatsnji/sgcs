export type VisitPurpose = "CONSULTA" | "CONTROLE";

export const VISIT_PURPOSE_LABELS: Record<VisitPurpose, string> = {
  CONSULTA: "Consulta (primeira vez ou novo problema)",
  CONTROLE: "Controlo (retorno / seguimento)",
};

/**
 * Códigos do catálogo para sugerir na fatura, por ordem de preferência: o catálogo
 * oficial SAUVIDA_V1 (CONS-CLIN-GER / CONS-CONTROLO) primeiro, depois o antigo seed.
 */
export const VISIT_PURPOSE_SERVICE_CODIGOS: Record<VisitPurpose, readonly string[]> = {
  CONSULTA: ["CONS-CLIN-GER", "CONS-GERAL"],
  CONTROLE: ["CONS-CONTROLO", "CONS-CONTROLE"],
};
