export interface EvolucaoClinica {
  id: number;
  consulta: number;
  tipo: string;
  observacoes: string;
  resposta_tratamento?: string;
  created_at: string;
}

export interface MedicamentoPrescrito {
  id?: number;
  nome: string;
  dosagem: string;
  forma_farmaceutica?: string;
  via?: string;
  frequencia: string;
  duracao: string;
  posologia?: string;
  observacoes?: string;
  estado?: string;
}

export interface Prescricao {
  id: number;
  consulta: number;
  paciente: number;
  paciente_nome?: string;
  estado: string;
  observacoes: string;
  medicamentos: MedicamentoPrescrito[];
  created_at: string;
}

export interface AltaMedica {
  id: number;
  consulta: number;
  motivo: string;
  condicao: string;
  recomendacoes: string;
  medicacao: string;
  seguimento: string;
  restricoes: string;
  created_at: string;
  updated_at: string;
}

/** Cabeçalho comum dos documentos impressos para o utente. */
export interface DocumentoClinicoBase {
  clinica: { nome: string; nif: string; morada: string; telefone: string; email: string };
  paciente: { nome: string; numero_processo: string; idade: number | null; sexo: string };
  medico: { nome: string; especialidade: string; numero_profissional: string };
  consulta_numero: string;
  data: string;
}

export interface PrescricaoImpressa extends DocumentoClinicoBase {
  alergias: string[];
  medicamentos: MedicamentoPrescrito[];
  observacoes: string;
}

export interface AltaImpressa extends DocumentoClinicoBase {
  data_consulta: string;
  diagnosticos: string[];
  medicamentos: MedicamentoPrescrito[];
  data_retorno: string | null;
  condicao: string;
  motivo: string;
  recomendacoes: string;
  medicacao: string;
  seguimento: string;
  restricoes: string;
}

export interface Tratamento {
  id: number;
  tipo: string;
  descricao: string;
  estado: string;
  data_inicio: string;
  data_fim?: string;
}

export interface HistoricoTerapeutico {
  prescricoes: Array<{ id: number; estado: string; created_at: string }>;
  tratamentos: Array<{ id: number; tipo: string; estado: string }>;
}
