import type { PropostaNegociacao } from "@/data/catalogo";

/** Negociação criada: exclui propostas canceladas ou recusadas. */
export function propostaContaComoNegociacaoCriada(proposta: PropostaNegociacao) {
  return proposta.status !== "Cancelada" && proposta.status !== "Recusada";
}

/** Proposta visível em `/negociacoes` e no recorte «Em negociação» (em análise na fila ou acordo aceito). */
export function propostaAtivaPainelNegociacao(proposta: PropostaNegociacao) {
  if (!propostaContaComoNegociacaoCriada(proposta)) return false;
  if (proposta.filaNegociacaoEm?.trim()) return true;
  return proposta.status === "Aceita";
}

/** Acordo confirmado: apenas proposta aceita com data de confirmação. */
export function propostaContaComoAcordoConfirmado(proposta: PropostaNegociacao) {
  return proposta.status === "Aceita" && Boolean(proposta.acordoConfirmadoEm?.trim());
}

/** Impede registrar outra proposta na mesma unidade (exceto após Recusada/Cancelada). */
export function propostaImpedeNovaPropostaNaUnidade(proposta: PropostaNegociacao) {
  return propostaContaComoNegociacaoCriada(proposta);
}

export function propostaBloqueandoNovaNaUnidade(
  propostas: PropostaNegociacao[],
  unidadeId: number,
): PropostaNegociacao | null {
  return (
    propostas.find((item) => item.unidadeId === unidadeId && propostaImpedeNovaPropostaNaUnidade(item)) ?? null
  );
}

export function mensagemBloqueioNovaProposta(proposta: PropostaNegociacao): string {
  if (proposta.status === "Em análise") {
    return "Já existe proposta em análise nesta unidade.";
  }
  if (proposta.status === "Aceita") {
    return "Há acordo aceito nesta unidade. Encerre o fluxo em Negociações antes de registrar nova proposta.";
  }
  return "Há proposta ativa nesta unidade.";
}