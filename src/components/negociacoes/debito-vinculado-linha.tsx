import {
  formatarData,
  formatarMoeda,
  persistedDebtBalance,
  type Debito,
} from "@/data/catalogo";

/** Rótulo do débito na proposta: saldo persistido (o que entra no valor proposto) e original, se diferente. */
export function DebitoVinculadoLinha({ debito }: { debito: Debito }) {
  const saldo = persistedDebtBalance(debito);
  const original = (debito.valorOriginal || debito.valor).trim();
  const saldoFmt = saldo ? formatarMoeda(saldo) : "—";
  const originalFmt = original && Number(original) > 0 ? formatarMoeda(original) : "";
  const mostraOriginal = Boolean(originalFmt && originalFmt !== saldoFmt);

  return (
    <span className="min-w-0 flex-1 text-body-sm text-on-surface">
      {debito.referencia} · {debito.descricao} · {saldoFmt} · venc. {formatarData(debito.dataVencimento)}
      {mostraOriginal ? <span className="mt-xs block text-on-surface-variant">Original {originalFmt}</span> : null}
    </span>
  );
}

export function DebitoVinculadoTotal({ centavos }: { centavos: number }) {
  if (centavos <= 0) return null;
  return (
    <p className="text-body-sm text-on-surface">
      Total selecionado:{" "}
      <span className="font-semibold tabular-nums">{formatarMoeda((centavos / 100).toFixed(2))}</span>
    </p>
  );
}
