import { unidadeNaFilaCobrancaAtiva, type Cadastros, type Unidade } from "@/data/catalogo";
import { unidadeEmNegociacaoOperacionalFromUnidade } from "@/lib/debitos/unidade-em-negociacao";
import { propostaContaComoAcordoConfirmado } from "@/lib/indicadores/regras-evento";

/** Critério de inclusão na fila operacional de `/atendimentos` (cobrança ativa sem acordo já confirmado). */
export function unidadeElegivelFilaAtendimento(
  unidade: Pick<Unidade, "id" | "status" | "situacao">,
  cadastros: Cadastros,
): boolean {
  if (unidade.status === "Inativa") return false;
  if (!unidadeNaFilaCobrancaAtiva(unidade)) return false;

  const unidadeCompleta = cadastros.unidades.find((item) => item.id === unidade.id);
  if (unidadeCompleta && unidadeEmNegociacaoOperacionalFromUnidade(cadastros, unidadeCompleta)) {
    return false;
  }

  return !cadastros.propostasNegociacao.some(
    (proposta) => proposta.unidadeId === unidade.id && propostaContaComoAcordoConfirmado(proposta),
  );
}