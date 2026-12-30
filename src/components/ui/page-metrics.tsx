import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { CardMetric, type CardMetricAccent } from "@/components/ui/card-metric";
import { CardMetricRow } from "@/components/ui/card-metric-row";
import { Icon } from "@/components/ui/icon";

export function metricAccentStyles(accent: CardMetricAccent = "primary") {
  const iconClassName =
    accent === "brass"
      ? "bg-gold-subtle text-brass"
      : accent === "critical"
        ? "bg-error-container text-status-critical"
        : accent === "tertiary"
          ? "bg-tertiary-fixed/40 text-tertiary-container"
          : "bg-primary-fixed/50 text-primary-container";

  const iconTone =
    accent === "brass"
      ? "text-brass"
      : accent === "critical"
        ? "text-status-critical"
        : accent === "tertiary"
          ? "text-tertiary-container"
          : "text-primary-container";

  return { iconClassName, iconTone };
}

export type PageMetricProps = {
  rotulo: string;
  valor: ReactNode;
  icon: LucideIcon;
  accent?: CardMetricAccent;
  /** Sobrescreve o fundo do ícone (ex.: verde em atendimentos hoje). */
  iconClassName?: string;
  /** Sobrescreve a cor do ícone quando `iconClassName` é customizado. */
  iconToneClassName?: string;
  detalhe?: string;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
};

/** Cartão de KPI — use dentro de `PageMetrics` (carrossel no mobile, grid no desktop). */
export function PageMetric({
  rotulo,
  valor,
  icon: Icone,
  accent = "primary",
  iconClassName,
  iconToneClassName,
  detalhe,
  onClick,
  ariaLabel,
  className,
}: PageMetricProps) {
  const padrao = metricAccentStyles(accent);
  const wrapClass = iconClassName ?? padrao.iconClassName;
  const tone = iconToneClassName ?? padrao.iconTone;

  return (
    <CardMetric
      accent={accent}
      rotulo={rotulo}
      valor={valor}
      detalhe={detalhe}
      iconClassName={wrapClass}
      className={className}
      onClick={onClick}
      ariaLabel={ariaLabel}
      icon={<Icon icon={Icone} size="md" className={tone} />}
    />
  );
}

export type PageMetricsProps = {
  children: ReactNode;
  "aria-label": string;
  className?: string;
  desktopCols?: 2 | 3 | 4;
};

/**
 * Linha de indicadores de página: carrossel com snap e pontos no mobile (&lt;768px);
 * grid de colunas iguais no desktop. Padrão do dashboard do atendente.
 */
export function PageMetrics({ children, "aria-label": ariaLabel, className, desktopCols = 4 }: PageMetricsProps) {
  return (
    <CardMetricRow aria-label={ariaLabel} className={className} desktopCols={desktopCols}>
      {children}
    </CardMetricRow>
  );
}