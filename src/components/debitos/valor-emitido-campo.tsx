"use client";

import { useEffect, useId, useState } from "react";
import { FormField, Input } from "@/components/ui/input";
import { issuedAmountForMonth, parseIssuedAmountInput } from "@/lib/condominios/issued-amounts";
import type { Condominio } from "@/data/catalogo";
import { formatarMoeda } from "@/data/catalogo";

type Props = {
  condominio: Condominio;
  yearMonth: string;
  disabled?: boolean;
  onSave: (issuedAmount: string) => Promise<void> | void;
};

function displayAmount(condominio: Condominio, yearMonth: string): string {
  const amount = issuedAmountForMonth(condominio, yearMonth);
  return amount == null ? "" : amount.toFixed(2);
}

/** Valor total emitido no mês da data-base — denominador do % de inadimplência (valor). */
export function ValorEmitidoCampo({ condominio, yearMonth, disabled, onSave }: Props) {
  const fieldId = useId();
  const [value, setValue] = useState(() => displayAmount(condominio, yearMonth));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setValue(displayAmount(condominio, yearMonth));
  }, [condominio, yearMonth]);

  async function commit() {
    const parsed = parseIssuedAmountInput(value);
    if (!parsed.ok) return;
    const next = parsed.value == null ? "" : parsed.value.toFixed(2);
    const current = issuedAmountForMonth(condominio, yearMonth);
    const currentRaw = current == null ? "" : current.toFixed(2);
    if (next === currentRaw) return;
    setSaving(true);
    try {
      await onSave(next);
    } finally {
      setSaving(false);
    }
  }

  const informado = issuedAmountForMonth(condominio, yearMonth);

  return (
    <section className="flex flex-col gap-sm rounded-lg border border-border-subtle bg-surface-card p-md shadow-card min-[768px]:flex-row min-[768px]:items-end min-[768px]:gap-lg">
      <FormField
        label={`Valor total emitido (${yearMonth.slice(5, 7)}/${yearMonth.slice(0, 4)})`}
        htmlFor={fieldId}
        className="min-w-0 min-[768px]:w-72"
      >
        <Input
          id={fieldId}
          inputMode="decimal"
          placeholder="0,00"
          value={value}
          disabled={disabled || saving}
          onChange={(event) => setValue(event.target.value)}
          onBlur={() => void commit()}
        />
      </FormField>
      <p className="min-w-0 flex-1 text-body-sm text-on-surface-variant min-[768px]:pb-1">
        Total cobrado no mês da data-base, incluindo o que já foi pago.
        {informado != null ? ` Atual: ${formatarMoeda(informado.toFixed(2))}.` : " Sem este valor o % por valor não aparece."}
      </p>
    </section>
  );
}
