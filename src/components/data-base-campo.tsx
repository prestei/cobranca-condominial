"use client";

import { useId } from "react";
import { FormField, Input } from "@/components/input";

type Props = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  className?: string;
};

/** Campo de data-base no topo: data a que se referem os valores e base dos dias de atraso. */
export function DataBaseCampo({ id, value, onChange, required, className }: Props) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <section
      className={`flex flex-col gap-sm rounded-lg border border-border-subtle bg-surface-card p-md shadow-card min-[768px]:flex-row min-[768px]:items-end min-[768px]:gap-lg ${className ?? ""}`}
    >
      <FormField label="Data-base" htmlFor={fieldId} required={required} className="min-w-0 min-[768px]:w-56">
        <Input
          id={fieldId}
          type="date"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </FormField>
      <p className="min-w-0 flex-1 text-body-sm text-on-surface-variant min-[768px]:pb-1">
        Data a que se referem os valores. Dias de atraso = data-base menos o vencimento de cada cobrança.
      </p>
    </section>
  );
}
