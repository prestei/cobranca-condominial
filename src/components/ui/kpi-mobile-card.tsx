import { PageMetric, type PageMetricProps } from "@/components/ui/page-metrics";

export type KpiMobileCardProps = Omit<PageMetricProps, "accent"> & {
  /** @deprecated Preferir `accent` em `PageMetric` dentro de `PageMetrics`. */
  destaque?: boolean;
};

/**
 * @deprecated Use `PageMetric` dentro de `PageMetrics` (carrossel no mobile).
 * Mantido para compatibilidade pontual — renderiza o mesmo `CardMetric` do desktop.
 */
export function KpiMobileCard({ destaque: _destaque = false, ...props }: KpiMobileCardProps) {
  return <PageMetric accent="primary" {...props} />;
}
