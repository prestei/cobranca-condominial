import type { SituacaoFilaOperacional } from "@/shared/lib/fila-helpers";

export type FilaCobrancaItem = {
  unidadeId: number;
  condominioId: number;
  identificacao: string;
  bloco: string;
  /** Novo | Em cobrança | Em negociação — ver helpers da fila. */
  situacao: SituacaoFilaOperacional;
  codigoRe: string | null;
  nomeAtendente: string | null;
  atendenteId: number | null;
  valorInadimplencia: string | null;
  diasAtrasoMax: number;
  ultimoAtendimento: string | null;
  proximoRetorno: string | null;
  proximoRetornoAtendimentoId: string | null;
  retornoSituacao: string;
};

export type FilaCobrancaResumo = {
  emCobranca: number;
  semResponsavel: number;
  retornosHoje: number;
};

export type FilaOrdenacaoCampo =
  | "condominio"
  | "unidade"
  | "inadimplencia"
  | "situacao"
  | "re"
  | "ultimoAtendimento"
  | "proximoRetorno";

export type FilaCobrancaFiltros = {
  condominioId?: number;
  situacao?: string;
  atendenteId?: number;
  codigoRe?: string;
  semResponsavel?: boolean;
  busca?: string;
  retorno?: "atrasado" | "hoje" | "semana" | "sem" | "todos";
  sort?: FilaOrdenacaoCampo;
  order?: "asc" | "desc";
};