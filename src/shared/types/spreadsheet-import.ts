import type { Condominio, Responsavel } from "@/data/catalogo";
import type { ResultadoNormalizacao } from "@/shared/types/import-normalization";
import type { UnidadeInput } from "@/shared/types/unit";

export type CondominioImportPayload = Omit<Condominio, "id">;

export type ResultadoLinhaImportacaoCondominio = {
  linha: number;
  payload?: CondominioImportPayload;
  erro?: string;
  camposNormalizados?: Record<string, ResultadoNormalizacao<string>>;
};

export type ResumoImportacaoCondominios = {
  linhas: ResultadoLinhaImportacaoCondominio[];
  importaveis: CondominioImportPayload[];
};

export type ResultadoLinhaImportacaoUnidade = {
  linha: number;
  payload?: UnidadeInput;
  erro?: string;
  camposNormalizados?: Record<string, ResultadoNormalizacao<string>>;
};

export type ResumoImportacaoUnidades = {
  linhas: ResultadoLinhaImportacaoUnidade[];
  importaveis: UnidadeInput[];
};

export type ResponsavelVinculoImportPayload = {
  unidadeId: number;
  responsavel: Omit<Responsavel, "id">;
  tipoVinculo: string;
  /** Rótulo do relatório (ex.: Proprietário, Dependente) — importação de contatos das unidades. */
  tipoRelatorio?: string;
  principal: boolean;
  identificadorExterno?: string;
};

export type ResultadoLinhaImportacaoResponsavel = {
  linha: number;
  payload?: ResponsavelVinculoImportPayload;
  erro?: string;
  camposNormalizados?: Record<string, ResultadoNormalizacao<string>>;
};

export type ResumoImportacaoResponsaveis = {
  linhas: ResultadoLinhaImportacaoResponsavel[];
  importaveis: ResponsavelVinculoImportPayload[];
};