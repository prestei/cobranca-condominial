import type { ResultadoValidacaoImportacao } from "@/shared/types/import-validation";

export type RegistroHistoricoCorrecaoPrevia = {
  linha: number;
  campo: string;
  valorOriginal: string;
  valorCorrigido: string;
  aplicadoEm: string;
  usuarioId: number;
  revalidacao: ResultadoValidacaoImportacao;
};

export type CorrecaoCampoPrevia = {
  campo: string;
  valorOriginal: string;
  valorCorrigido: string;
};