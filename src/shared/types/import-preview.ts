import type { ConflitoImportacaoLinha } from "@/shared/types/import-duplicates";
import type { SituacaoLinhaImportacao } from "@/shared/types/import-center";
import type { RegistroValidadoImportacao } from "@/shared/types/import-validation";

export type IndicadorPreVisualizacaoImportacao = "valido" | "atencao" | "erro";

export type ContagensPreVisualizacaoImportacao = {
  validos: number;
  atencao: number;
  erros: number;
  duplicidades: number;
};

export type CorrecaoPreviaSerializada = {
  campo: string;
  valorOriginal: string;
  valorCorrigido: string;
};

export type LinhaPreVisualizacaoSerializada = {
  linha: number;
  situacao: SituacaoLinhaImportacao;
  mensagem?: string;
  resumo?: Record<string, string>;
  conflito?: ConflitoImportacaoLinha;
  validacao?: RegistroValidadoImportacao;
  correcoes?: CorrecaoPreviaSerializada[];
};