import { unidadeNaFilaCobrancaAtiva, type Cadastros, type Unidade } from "@/data/catalogo";
import type { CadastrosOperacionalIndexes } from "@/shared/lib/cadastros-operacional-indexes";
import {
  situacaoOperacionalFila,
  variantBadgeSituacaoFila,
  type SituacaoFilaOperacional,
} from "@/shared/lib/fila-helpers";

const ROTULO_FASE_LISTAGEM: Record<SituacaoFilaOperacional, string> = {
  Novo: "Aguardando atendimento",
  "Em cobrança": "Em atendimento",
  "Em negociação": "Em negociação",
  "Revisar situação": "Revisar situação",
};

export type FaseOperacionalUnidadeListagem = {
  rotulo: string;
  canonico: SituacaoFilaOperacional;
  variant: ReturnType<typeof variantBadgeSituacaoFila>;
};

/** Fase operacional (fila de atendimentos / negociação) para a listagem de unidades. */
export function faseOperacionalUnidadeListagem(
  cadastros: Cadastros,
  unidade: Unidade,
  opts: { temDebitoOperacionalAberto: boolean; indexes?: CadastrosOperacionalIndexes },
): FaseOperacionalUnidadeListagem | null {
  const temAtribuicao = opts.indexes
    ? opts.indexes.atribuicaoVigentePorUnidade.has(unidade.id)
    : cadastros.atribuicoesCobranca.some(
        (item) => item.unidadeId === unidade.id && !item.encerradoEm,
      );
  const canonico = situacaoOperacionalFila(cadastros, unidade, temAtribuicao);
  const emNegociacaoOuRevisao =
    canonico === "Em negociação" || canonico === "Revisar situação";
  const emOperacao =
    opts.temDebitoOperacionalAberto ||
    unidadeNaFilaCobrancaAtiva(unidade) ||
    temAtribuicao ||
    emNegociacaoOuRevisao;

  if (!emOperacao) return null;

  return {
    canonico,
    rotulo: ROTULO_FASE_LISTAGEM[canonico],
    variant: variantBadgeSituacaoFila(canonico),
  };
}

export function rotuloFaseOperacionalUnidadeListagem(
  cadastros: Cadastros,
  unidade: Unidade,
  opts: { temDebitoOperacionalAberto: boolean },
): string {
  return faseOperacionalUnidadeListagem(cadastros, unidade, opts)?.rotulo ?? "";
}