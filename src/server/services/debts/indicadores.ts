import {
  debitoAbertoNaData,
  debitoAbertoOperacionalNaData,
  diasDeAtraso,
  persistedDebtBalanceAmount,
  type Cadastros,
  type Condominio,
  type Debito,
} from "@/data/catalogo";
import {
  delinquencyTrackingDaysForCondominiumId,
  isAboveDelinquencyTrackingLimit,
  resolveDelinquencyTrackingDays,
} from "@/lib/inadimplencia/delinquency-tracking";
import { yearMonthFromIso } from "@/lib/condominios/issued-amounts";
import {
  percentualInadimplenciaUnidades,
  percentualInadimplenciaValor,
  valorTotalEmitidoNoMes,
} from "@/lib/debitos/percentual-inadimplencia";

export type DebitoIndicadoresInput = {
  debitos: Debito[];
  dataBase: string;
  /** Legado: usado só quando `catalog` não é informado. */
  limiteDias?: number;
  unidadesCarteira: number;
  catalog?: Cadastros;
  /** Condomínios do recorte (para o valor emitido do mês da data-base). */
  condominiosNoRecorte?: Condominio[];
};

export type { DebitoIndicadores } from "@/shared/types/dashboard";
import type { DebitoIndicadores } from "@/shared/types/dashboard";

/** Soma saldo persistido de cada registro do recorte (um valor por linha na base). */
export function somarValorAtualizado(itens: Debito[]): number {
  let total = 0;
  for (const item of itens) {
    total += persistedDebtBalanceAmount(item);
  }
  return total;
}

export function somarValorOriginal(itens: Debito[]): number {
  let total = 0;
  for (const item of itens) {
    total += Number(item.valorOriginal) || 0;
  }
  return total;
}

/** Usa apenas valores persistidos; não calcula juros, multa ou correção. */
function trackingDaysForDebt(item: Debito, input: DebitoIndicadoresInput): number {
  if (input.catalog) {
    return delinquencyTrackingDaysForCondominiumId(item.condominioId, input.catalog);
  }
  return resolveDelinquencyTrackingDays(
    input.limiteDias != null ? { delinquencyTrackingDays: input.limiteDias } : null,
  );
}

export function calcularIndicadoresInadimplencia(input: DebitoIndicadoresInput): DebitoIndicadores {
  const { debitos, dataBase, unidadesCarteira } = input;
  const emAbertoNaData = debitos.filter((item) => debitoAbertoNaData(item, dataBase));
  const diasNaBase = (item: Debito) => diasDeAtraso(item.dataVencimento, dataBase);

  const totalOriginal = somarValorOriginal(emAbertoNaData);
  const totalAtualizado = somarValorAtualizado(emAbertoNaData);
  const ateLimite = somarValorAtualizado(
    emAbertoNaData.filter(
      (item) => !isAboveDelinquencyTrackingLimit(diasNaBase(item), trackingDaysForDebt(item, input)),
    ),
  );
  const acimaLimite = somarValorAtualizado(
    emAbertoNaData.filter((item) =>
      isAboveDelinquencyTrackingLimit(diasNaBase(item), trackingDaysForDebt(item, input)),
    ),
  );

  const emAbertoOperacionalNaData = emAbertoNaData.filter((item) =>
    debitoAbertoOperacionalNaData(item, dataBase),
  );
  const unidadesDevedoras = new Set(emAbertoOperacionalNaData.map((item) => item.unidadeId)).size;
  const percentualUnidades = percentualInadimplenciaUnidades(unidadesDevedoras, unidadesCarteira);

  const yearMonth = yearMonthFromIso(dataBase);
  const vencidosNoMes = yearMonth
    ? emAbertoNaData.filter((item) => yearMonthFromIso(item.dataVencimento) === yearMonth)
    : [];
  const valorVencidoNaoPagoPeriodo = somarValorOriginal(vencidosNoMes);
  const condominiosNoRecorte =
    input.condominiosNoRecorte ??
    input.catalog?.condominios.filter((item) => emAbertoNaData.some((debito) => debito.condominioId === item.id)) ??
    [];
  const valorTotalEmitidoPeriodo = valorTotalEmitidoNoMes(condominiosNoRecorte, dataBase);
  const percentualValor =
    valorTotalEmitidoPeriodo == null
      ? null
      : percentualInadimplenciaValor(valorVencidoNaoPagoPeriodo, valorTotalEmitidoPeriodo);

  return {
    totalOriginal,
    totalAtualizado,
    ateLimite,
    acimaLimite,
    unidadesDevedoras,
    percentualUnidades,
    percentualValor,
    valorVencidoNaoPagoPeriodo,
    valorTotalEmitidoPeriodo,
    quantidadeEmAberto: emAbertoNaData.length,
  };
}
