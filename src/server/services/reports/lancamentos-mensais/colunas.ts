export const COLUNAS_LANCAMENTOS_MENSAIS = [
  "CONDOMÍNIO",
  "CONDÔMINO",
  "UNIDADE",
  "VALOR DO DÉBITO",
  "%",
  "Valor do Honorário",
  "Valor do Acordo",
  "SITUAÇÃO",
  "Observação",
  "LANÇADO",
] as const;

export type ColunaLancamentosMensais = (typeof COLUNAS_LANCAMENTOS_MENSAIS)[number];

export type CelulaLancamentosMensais = string | number;

export type LinhaLancamentosMensais = CelulaLancamentosMensais[];