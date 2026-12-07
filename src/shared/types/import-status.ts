export type SituacaoImportacao =
  | "Em processamento"
  | "Aguardando conferencia"
  | "Aguardando aprovacao"
  | "Aprovada"
  | "Concluida"
  | "Concluida parcialmente"
  | "Cancelada"
  | "Rejeitada"
  | "Falhou";

export type ResumoInconsistenciasImportacao = {
  erros: number;
  atencao: number;
  duplicados: number;
  revisoes: number;
  manualProtegido: number;
  ignorados: number;
  amostra: Array<{ linha: number; mensagem: string }>;
};