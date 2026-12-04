import {
  debitoAbertoNaData,
  debitoAbertoOperacionalNaData,
  type Condominio,
  type Debito,
} from "@/data/catalogo";
import { issuedAmountForMonth, yearMonthFromIso } from "@/lib/condominios/issued-amounts";

function somarValorOriginalVencido(itens: Debito[]): number {
  const vistos = new Set<string>();
  let total = 0;
  for (const item of itens) {
    const ext = item.identificadorExterno.trim();
    const chave = ext ? `ext:${ext.toLocaleLowerCase("pt-BR")}` : `id:${item.id}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    total += Number(item.valorOriginal) || 0;
  }
  return total;
}

export type PercentuaisInadimplenciaCondominio = {
  unidadesDevedoras: number;
  unidadesTotal: number;
  percentualUnidades: number | null;
  percentualValor: number | null;
};

/** Unidades com débito vencido ÷ total de unidades do condomínio × 100. */
export function percentualInadimplenciaUnidades(
  unidadesDevedoras: number,
  totalUnidades: number,
): number | null {
  if (totalUnidades <= 0) return null;
  return (unidadesDevedoras / totalUnidades) * 100;
}

/** Valor vencido e não pago ÷ valor total emitido no mesmo período × 100. */
export function percentualInadimplenciaValor(
  valorVencidoNaoPago: number,
  valorTotalEmitido: number,
): number | null {
  if (valorTotalEmitido <= 0) return null;
  return (valorVencidoNaoPago / valorTotalEmitido) * 100;
}

export function formatarPercentualInadimplencia(valor: number | null | undefined): string {
  if (valor == null || !Number.isFinite(valor)) return "—";
  return `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

/**
 * Soma o valor emitido do mês da data-base. `null` se algum condomínio do recorte não informou o mês.
 * Zero informado conta; ausência não é inventada.
 */
export function valorTotalEmitidoNoMes(
  condominios: Condominio[],
  dataBase: string,
): number | null {
  const yearMonth = yearMonthFromIso(dataBase);
  if (!yearMonth || condominios.length === 0) return null;
  let total = 0;
  for (const condominium of condominios) {
    const amount = issuedAmountForMonth(condominium, yearMonth);
    if (amount == null) return null;
    total += amount;
  }
  return total;
}

/** Percentuais do glossário para um condomínio na data-base. */
export function percentuaisInadimplenciaCondominio(
  debitosCondominio: Debito[],
  dataBase: string,
  condominio: Pick<Condominio, "issuedAmountsByMonth"> | undefined,
  unidadesTotalCondominio: number,
): PercentuaisInadimplenciaCondominio {
  const abertos = debitosCondominio.filter((item) => debitoAbertoNaData(item, dataBase));
  const operacional = abertos.filter((item) => debitoAbertoOperacionalNaData(item, dataBase));
  const unidadesDevedoras = new Set(operacional.map((item) => item.unidadeId)).size;
  const yearMonth = yearMonthFromIso(dataBase);
  const vencidosNoMes = yearMonth
    ? abertos.filter((item) => yearMonthFromIso(item.dataVencimento) === yearMonth)
    : [];
  const emitido = yearMonth && condominio ? issuedAmountForMonth(condominio, yearMonth) : null;
  return {
    unidadesDevedoras,
    unidadesTotal: unidadesTotalCondominio,
    percentualUnidades: percentualInadimplenciaUnidades(unidadesDevedoras, unidadesTotalCondominio),
    percentualValor:
      emitido == null ? null : percentualInadimplenciaValor(somarValorOriginalVencido(vencidosNoMes), emitido),
  };
}
