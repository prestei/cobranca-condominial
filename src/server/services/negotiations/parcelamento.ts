/** Utilitários de parcelamento com integridade de centavos. */

function centavos(valor: string): number {
  const bruto = String(valor).trim().replace(/\s/g, "");
  if (!bruto) return 0;
  // Formato pt-BR (ex.: 1.234,56) — alinhado à normalização em acordos/importação.
  const normalizado = bruto.includes(",")
    ? bruto.replace(/\./g, "").replace(",", ".")
    : bruto.replace(",", ".");
  const n = Number(normalizado);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

function deCentavos(c: number): string {
  return (c / 100).toFixed(2);
}

/** Distribui o total em N parcelas; o arredondamento fica nas primeiras parcelas. */
/** Saldo parcelável após a entrada (em reais, formato 0.00). */
export function valorLiquidoParaParcelamento(valorTotal: string, valorEntrada?: string): string {
  const totalCent = centavos(valorTotal);
  const entradaCent = centavos(valorEntrada?.trim() ? valorEntrada : "0");
  if (entradaCent < 0 || entradaCent > totalCent) {
    throw new Error("INVALID_DOWN_PAYMENT");
  }
  return deCentavos(totalCent - entradaCent);
}

/** Soma máxima das parcelas ativas: valor negociado menos a entrada. */
export function valorAlvoSomaParcelasAcordo(valorProposto: string, valorEntrada?: string): string {
  return valorLiquidoParaParcelamento(valorProposto, valorEntrada);
}

export function distribuirValorEmParcelas(valorTotal: string, quantidade: number): string[] {
  if (!Number.isFinite(quantidade) || quantidade <= 0) {
    throw new Error("INVALID_INSTALLMENT_COUNT");
  }
  const totalCent = centavos(valorTotal);
  if (totalCent <= 0) {
    throw new Error("INVALID_AMOUNT");
  }
  const base = Math.floor(totalCent / quantidade);
  const resto = totalCent - base * quantidade;
  const partes: number[] = Array.from({ length: quantidade }, () => base);
  for (let i = 0; i < resto; i++) {
    partes[i] = (partes[i] ?? 0) + 1;
  }
  return partes.map(deCentavos);
}

export function somaValoresParcelas(valores: string[]): number {
  return valores.reduce((sum, item) => sum + centavos(item), 0);
}

export function datasVencimentoMensais(primeiroVencimento: string, quantidade: number): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(primeiroVencimento)) {
    throw new Error("INVALID_DUE_DATE");
  }
  const [ano, mes, dia] = primeiroVencimento.split("-").map(Number);
  const datas: string[] = [];
  for (let i = 0; i < quantidade; i++) {
    const d = new Date(Date.UTC(ano, mes - 1 + i, dia));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    datas.push(`${y}-${m}-${dd}`);
  }
  return datas;
}

export function parcelasCoerentesComValorAcordado(somaParcelasCent: number, valorAcordadoCent: number): boolean {
  return Math.abs(somaParcelasCent - valorAcordadoCent) <= 1;
}

/** Cronograma parcial: soma ativa não pode ultrapassar o valor negociado. */
export function somaParcelasAtivaNaoExcedeAcordado(somaParcelasCent: number, valorAcordadoCent: number): boolean {
  return somaParcelasCent <= valorAcordadoCent + 1;
}

/** Valor previsto sugerido ao incluir a próxima parcela (resto ÷ parcelas faltantes, quando houver). */
export function sugerirValorProximaParcela(
  /** Soma alvo do cronograma (em geral valor negociado − entrada). */
  valorBaseParcelas: string,
  parcelasAtivas: { valorPrevisto: string }[],
  quantidadeTotalEsperada: number | null | undefined,
): string {
  const somaCent = parcelasAtivas.reduce((sum, item) => sum + centavos(item.valorPrevisto), 0);
  const alvoCent = centavos(valorBaseParcelas);
  const restanteCent = Math.max(0, alvoCent - somaCent);
  if (restanteCent <= 0) return "0.00";
  const faltam =
    quantidadeTotalEsperada && quantidadeTotalEsperada > parcelasAtivas.length
      ? quantidadeTotalEsperada - parcelasAtivas.length
      : 1;
  const partes = distribuirValorEmParcelas(deCentavos(restanteCent), faltam);
  return partes[0] ?? deCentavos(restanteCent);
}

export { centavos as centavosMonetarios, deCentavos as monetarioDeCentavos };
