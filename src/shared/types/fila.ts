import type { SituacaoFilaOperacional } from "@/shared/lib/fila-helpers";
import type { FilaNegociacaoResumo } from "@/shared/lib/negociacao-fila-reflexo";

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
  /** Proposta em andamento vinculada à unidade (Painel de Atendimento). */
  negociacao: FilaNegociacaoResumo | null;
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

export type FilaRecorteOperacao = "todos" | "com_proposta";

export type FilaCobrancaFiltros = {
  condominioId?: number;
  /** Garante a unidade na 1ª página após «Iniciar atendimento» (deep link). */
  unidadeDestaque?: number;
  situacao?: string;
  atendenteId?: number;
  codigoRe?: string;
  semResponsavel?: boolean;
  busca?: string;
  retorno?: "atrasado" | "hoje" | "semana" | "sem" | "todos";
  /** Recorte da fila lateral do atendente («Com proposta em análise»). */
  recorte?: FilaRecorteOperacao;
  sort?: FilaOrdenacaoCampo;
  order?: "asc" | "desc";
};

export const FILA_PAGE_SIZE_PADRAO = 20;
export const FILA_PAGE_SIZE_MAX_PAGINADA = 100;
export const FILA_PAGE_SIZE_MAX_AGRUPADA = 3000;

/** Fila lateral do atendente/advogado: quem teve contato mais recente (disparo ou palitagem) sobe. */
export const FILA_OPERACAO_ORDENACAO_PADRAO = {
  sort: "ultimoAtendimento",
  order: "desc",
} as const satisfies Pick<FilaCobrancaFiltros, "sort" | "order">;