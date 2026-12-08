type Props = {
  className?: string;
};

/** Fórmulas do glossário (proposta oficial) — % de inadimplência por valor e por unidades. */
export function PercentuaisInadimplenciaGlossario({ className }: Props) {
  return (
    <section
      aria-label="Definição dos percentuais de inadimplência"
      className={`rounded-lg border border-border-subtle bg-surface-subtle px-md py-sm text-body-sm text-on-surface-variant ${className ?? ""}`}
    >
      <dl className="grid grid-cols-1 gap-sm min-[768px]:grid-cols-2 min-[768px]:gap-md">
        <div className="min-w-0">
          <dt className="text-label text-on-surface">% de inadimplência (valor)</dt>
          <dd className="mt-xs leading-snug">
            Valor vencido e não pago ÷ valor total emitido no mesmo período × 100
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-label text-on-surface">% de inadimplência (unidades)</dt>
          <dd className="mt-xs leading-snug">
            Unidades com débito vencido ÷ total de unidades do condomínio × 100
          </dd>
        </div>
      </dl>
    </section>
  );
}