/** Resultado de normalização de um campo importado (original preservado para rastreio). */
export type ResultadoNormalizacao<T> = {
  original: string;
  normalizado: T | null;
  vazio: boolean;
  ambiguo?: boolean;
  erro?: string;
};

export type TipoCampoNormalizacao =
  | "data"
  | "monetario"
  | "decimal"
  | "telefone"
  | "email"
  | "cpfCnpj"
  | "nome"
  | "codigo"
  | "categoria"
  | "vazio";

export type SpecCampoNormalizacao = {
  tipo: TipoCampoNormalizacao;
  raw: string | undefined | null;
  obrigatorio?: boolean;
};

export type OpcoesValorMonetario = {
  obrigatorio?: boolean;
  casasDecimais?: number;
  valorSeVazio?: string | null;
};

export type OpcoesDecimal = {
  obrigatorio?: boolean;
  casasDecimais?: number;
  valorSeVazio?: string | null;
};