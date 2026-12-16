import type { ResultadoEstado } from "@/types/laboratoryResult";

export const RESULTADO_STATUS_LABELS: Record<ResultadoEstado, string> = {
  EM_PROCESSAMENTO: "Em processamento",
  RESULTADO_PENDENTE: "Resultado pendente",
  VALIDADO: "Validado",
  ENTREGUE: "Entregue",
};

export const RESULTADO_STATUS_VARIANT: Record<
  ResultadoEstado,
  "default" | "success" | "warning" | "danger" | "info"
> = {
  EM_PROCESSAMENTO: "info",
  RESULTADO_PENDENTE: "warning",
  VALIDADO: "success",
  ENTREGUE: "default",
};

export const INTERPRETACAO_LABELS: Record<string, string> = {
  NORMAL: "Normal",
  ALTO: "Alto",
  BAIXO: "Baixo",
  CRITICO: "Crítico",
  ALTERADO: "Alterado",
  NAO_AVALIADO: "Não avaliado",
};

export const INTERPRETACAO_COLORS: Record<string, string> = {
  NORMAL: "bg-emerald-50 text-emerald-800 border-emerald-200",
  ALTO: "bg-amber-50 text-amber-800 border-amber-200",
  BAIXO: "bg-sky-50 text-sky-800 border-sky-200",
  CRITICO: "bg-red-50 text-red-800 border-red-200",
  ALTERADO: "bg-red-50 text-red-800 border-red-200",
  NAO_AVALIADO: "bg-slate-50 text-slate-600 border-slate-200",
};
