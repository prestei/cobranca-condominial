import type { Debito } from "@/data/catalogo";
import {
  reavaliarQuitacaoAposGravarDebito,
  reavaliarQuitacaoESituacaoUnidade,
  type SyncSettlementMeta,
} from "@/lib/debitos/settlement-sync";

export type SyncOperationalMeta = SyncSettlementMeta;

export {
  debitoComObrigacoesCumpridas,
  debitoEmNegociacaoPainel,
  mapaVinculoObrigacaoPorDebito,
  situacaoCobrancaDestinoAposReavaliacao,
  unidadeEmNegociacaoOperacional,
  unidadeEmNegociacaoOperacionalFromUnidade,
  type VinculoComDebtId,
  type VinculoObrigacaoDebito,
} from "@/lib/debitos/settlement-rules";

export async function sincronizarSituacaoOperacionalUnidade(
  unitId: number,
  meta?: SyncOperationalMeta,
): Promise<void> {
  await reavaliarQuitacaoESituacaoUnidade(unitId, meta);
}

export async function sincronizarSituacaoOperacionalAposGravarDebito(
  debito: Debito,
  meta?: SyncOperationalMeta,
): Promise<void> {
  await reavaliarQuitacaoAposGravarDebito(debito, meta);
}