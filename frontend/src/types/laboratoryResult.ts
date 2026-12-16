export type ResultadoEstado =
  | "EM_PROCESSAMENTO"
  | "RESULTADO_PENDENTE"
  | "VALIDADO"
  | "ENTREGUE";

export interface ParametroResultado {
  id?: number;
  nome: string;
  valor: string;
  unidade: string;
  valor_minimo: string;
  valor_maximo: string;
  /** Resultado esperado em texto (ex.: «Negativo»), quando não há intervalo. */
  referencia?: string;
  interpretacao: string;
  ordem?: number;
}

export interface AnexoResultado {
  id: number;
  tipo: string;
  descricao: string;
  nome_ficheiro: string;
  ficheiro_url: string | null;
  created_at?: string;
}

export interface LaboratoryResult {
  id: number;
  pedido_laboratorial: number;
  numero_pedido: string;
  paciente_id: number;
  paciente_nome: string;
  paciente_codigo?: string;
  paciente_sexo?: string | null;
  paciente_sexo_label?: string | null;
  paciente_birth_date?: string | null;
  paciente_idade?: number | null;
  paciente_telefone?: string | null;
  data_pedido?: string | null;
  medico_externo?: string;
  exames_nomes?: string[];
  /** Secção da folha de resultados (um pedido tem um só exame). */
  categoria?: string;
  categoria_label?: string;
  consulta_id: number | null;
  medico_nome: string | null;
  estado: ResultadoEstado;
  responsavel: number | null;
  responsavel_nome: string | null;
  validado_por: number | null;
  validado_por_nome: string | null;
  data_resultado: string | null;
  data_validacao: string | null;
  data_publicacao: string | null;
  observacoes: string;
  conclusao: string;
  parametros: ParametroResultado[];
  anexos: AnexoResultado[];
  editavel: boolean;
  /** Validado e reaberto para correcção; fora do lab mostra os valores anteriores. */
  em_correccao: boolean;
  correccao_motivo: string;
  correccoes: ResultadoCorreccao[];
  created_at: string;
  updated_at: string;
}

export interface ResultadoCorreccao {
  id: number;
  motivo: string;
  valores_anteriores: {
    conclusao?: string;
    observacoes?: string;
    parametros?: ParametroResultado[];
    data_validacao?: string | null;
    validado_por?: string | null;
  };
  aberta_por_nome: string | null;
  created_at: string;
  concluida_em: string | null;
  concluida_por_nome: string | null;
}

export interface LaboratoryResultSummary {
  resultados_pendentes: number;
  resultados_validados: number;
  resultados_entregues_hoje: number;
  tempo_medio_validacao_minutos: number;
  exames_por_tecnico: Array<{ tecnico: string; total: number }>;
  exames_por_dia: Array<{ data: string | null; total: number }>;
}

export interface ClinicalLaboratoryResult {
  id: number;
  pedido_laboratorial_id: number;
  numero_pedido: string;
  estado: ResultadoEstado;
  data_resultado: string | null;
  data_validacao: string | null;
  responsavel: string | null;
  /** false = ainda não validado: sem valores para a equipa clínica. */
  disponivel?: boolean;
  em_correccao?: boolean;
  correccao_motivo?: string;
  conclusao: string;
  observacoes: string;
  parametros: ParametroResultado[];
  anexos: AnexoResultado[];
}
