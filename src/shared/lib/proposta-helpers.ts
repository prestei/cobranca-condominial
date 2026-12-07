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