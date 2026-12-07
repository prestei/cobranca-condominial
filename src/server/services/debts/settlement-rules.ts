import {
  type Cadastros,
  type Debito,
  type Unidade,
  hojeIso,
  situacaoCobrancaUnidade,
  situacoesUnidade,
  unidadeNaFilaCobrancaAtiva,
} from "@/data/catalogo";
import {
  SITUACAO_OPERACIONAL_EM_NEGOCIACAO,
  debitoInadimplenciaAtiva,
  idsDebitosEmNegociacaoAtiva,
  situacaoOperacionalDebito,
} from "@/lib/debitos/operational-situation";
import { propostaContaComoNegociacaoCriada } from "@/shared/lib/proposta-helpers";
import { centavosMonetarios } from "@/lib/negociacoes/parcelamento";
import { unidadeInadimplenteOperacional } from "@/lib/unidades/delinquency-periods";

type SituacaoCobranca = (typeof situacoesUnidade)[number];

export function situacaoCobrancaDestinoAposReavaliacao(
  unidade: Pick<Unidade, "situacao">,
  debitos: Debito[],
  dataBase = hojeIso(),
): SituacaoCobranca | null {
  if (!unidadeNaFilaCobrancaAtiva(unidade)) return null;
  if (unidadeInadimplenteOperacional(debitos, dataBase)) return null;
  const atual = situacaoCobrancaUnidade(unidade);
  if (atual === "Sem cobrança") return null;
  return "Sem cobrança";
}

export function unidadeEmNegociacaoOperacionalFromUnidade(cadastros: Cadastros, unidade: Unidade): boolean {
  if (situacaoCobrancaUnidade(unidade) === "Em acordo") return true;

  for (const proposta of cadastros.propostasNegociacao) {
    if (proposta.unidadeId !== unidade.id || !propostaContaComoNegociacaoCriada(proposta)) continue;
    if (proposta.filaNegociacaoEm?.trim()) return true;
    if (proposta.status === "Aceita") return true;
  }

  return cadastros.debitos.some(
    (debito) =>
      debito.unidadeId === unidade.id &&
      debitoInadimplenciaAtiva(debito) &&
      situacaoOperacionalDebito(debito) === SITUACAO_OPERACIONAL_EM_NEGOCIACAO,
  );
}

export function unidadeEmNegociacaoOperacional(cadastros: Cadastros, unidadeId: number): boolean {
  const unidade = cadastros.unidades.find((item) => item.id === unidadeId);
  if (!unidade) return false;
  return unidadeEmNegociacaoOperacionalFromUnidade(cadastros, unidade);
}

export function debitoEmNegociacaoPainel(
  item: Pick<Debito, "id" | "unidadeId" | "situacaoOperacional">,
  cadastros: Cadastros,
  emNegociacaoIds?: Set<number>,
): boolean {
  const ids = emNegociacaoIds ?? idsDebitosEmNegociacaoAtiva(cadastros.propostasNegociacao);
  if (ids.has(item.id)) return true;
  if (situacaoOperacionalDebito(item) === SITUACAO_OPERACIONAL_EM_NEGOCIACAO) return true;
  return unidadeEmNegociacaoOperacional(cadastros, item.unidadeId);
}

export type VinculoObrigacaoDebito = {
  proposalId: string;
  formalizadoEm: string;
  valorNegociadoAlocado: string;
  valorPagoConfirmado: string;
  saldoRestante: string;
};

export function debitoComObrigacoesCumpridas(
  debito: Pick<Debito, "status" | "dataPagamento" | "valorPago">,
  vinculoFormalizado: VinculoObrigacaoDebito | null | undefined,
): boolean {
  if (vinculoFormalizado?.formalizadoEm?.trim()) {
    const negociadoCent = centavosMonetarios(vinculoFormalizado.valorNegociadoAlocado);
    if (negociadoCent <= 0) return false;
    const saldoCent = centavosMonetarios(vinculoFormalizado.saldoRestante);
    const pagoCent = centavosMonetarios(vinculoFormalizado.valorPagoConfirmado);
    return saldoCent <= 0 && pagoCent >= negociadoCent;
  }

  if (debito.status !== "Pago") return false;
  if (!debito.dataPagamento?.trim()) return false;
  const valorPagoCent = centavosMonetarios(debito.valorPago);
  return valorPagoCent > 0;
}

export type VinculoComDebtId = VinculoObrigacaoDebito & { debtId: number };

export function mapaVinculoObrigacaoPorDebito(vinculos: VinculoComDebtId[]): Map<number, VinculoObrigacaoDebito> {
  const mapa = new Map<number, VinculoObrigacaoDebito>();
  for (const item of vinculos) {
    if (mapa.has(item.debtId)) continue;
    mapa.set(item.debtId, item);
  }
  return mapa;
}