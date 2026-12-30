"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, BarChart3, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type CardMetricAccent } from "@/components/ui/card-metric";
import { FiltrosSection } from "@/components/ui/filtros-section";
import { PageMetric, PageMetrics } from "@/components/ui/page-metrics";
import { Grade, Leitura } from "@/components/dashboard/dashboard-shared";

export { Grade, Leitura };

export type RelatorioMetricaItem = {
  valor: string;
  rotulo: string;
  destaque?: boolean;
  accent?: CardMetricAccent;
  detalhe?: string;
  icon?: LucideIcon;
  onClick?: () => void;
  selecionado?: boolean;
};

/** Indicadores com carrossel no mobile (`PageMetrics`) — mesmo padrão do dashboard. */
export function RelatorioMetricas({
  itens,
  desktopCols = 4,
  mobileCols: _mobileCols = 2,
  className = "",
}: {
  itens: RelatorioMetricaItem[];
  desktopCols?: 2 | 3 | 4 | 5;
  /** @deprecated O mobile usa carrossel; colunas em grade não se aplicam mais. */
  mobileCols?: 1 | 2 | 3;
  className?: string;
}) {
  const cols: 2 | 3 | 4 = desktopCols === 5 ? 4 : desktopCols;
  return (
    <section aria-label="Indicadores do relatório" className={className}>
      <PageMetrics aria-label="Indicadores do relatório" desktopCols={cols}>
        {itens.map((item) => (
          <RelatorioMetrica key={item.rotulo} {...item} />
        ))}
      </PageMetrics>
    </section>
  );
}

export function RelatorioPainel({ titulo, nota, children }: { titulo: string; nota?: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-md rounded-xl border border-border-subtle bg-surface-card p-md shadow-card min-[768px]:p-lg">
      <div className="flex flex-col gap-xs">
        <h2 className="text-headline-sm text-on-surface">{titulo}</h2>
        {nota ? <p className="text-body-sm text-on-surface-variant">{nota}</p> : null}
      </div>
      {children}
    </section>
  );
}

type RelatorioMetricaProps = RelatorioMetricaItem;

export function RelatorioMetrica({
  valor,
  rotulo,
  destaque = false,
  accent,
  detalhe = "No período filtrado",
  icon: Icone = BarChart3,
  onClick,
  selecionado = false,
}: RelatorioMetricaProps) {
  const accentFinal = accent ?? (destaque ? "brass" : "primary");
  const iconClass =
    accentFinal === "brass"
      ? "bg-gold-subtle text-brass"
      : accentFinal === "critical"
        ? "bg-error-container text-status-critical"
        : accentFinal === "tertiary"
          ? "bg-tertiary-fixed/40 text-tertiary-container"
          : "bg-primary-fixed/50 text-primary-container";

  const tituloMetrica = rotulo.charAt(0).toUpperCase() + rotulo.slice(1);

  const iconTone =
    accentFinal === "brass"
      ? "text-brass"
      : accentFinal === "critical"
        ? "text-status-critical"
        : accentFinal === "tertiary"
          ? "text-tertiary-container"
          : "text-primary-container";

  return (
    <PageMetric
      accent={accentFinal}
      rotulo={tituloMetrica}
      valor={valor}
      detalhe={onClick ? `${detalhe} Toque para ver registros.` : detalhe}
      iconClassName={iconClass}
      iconToneClassName={iconTone}
      icon={Icone}
      className={selecionado ? "border-primary-container ring-1 ring-primary-container/25" : undefined}
      onClick={onClick}
      ariaLabel={onClick ? `Ver registros: ${tituloMetrica}` : undefined}
    />
  );
}

export function RelatorioFiltros({ children }: { children: ReactNode }) {
  return <FiltrosSection>{children}</FiltrosSection>;
}

export function VoltarRelatoriosHub({ className }: { className?: string } = {}) {
  const router = useRouter();
  return (
    <Button size="sm" variant="ghost" className={className} onClick={() => router.push("/relatorios")}>
      <Icon icon={ArrowLeft} size="sm" />
      Voltar
    </Button>
  );
}

export function RelatorioSecaoTabela({ titulo, nota, children }: { titulo: string; nota?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-md">
      <div className="flex flex-col gap-xs">
        <h2 className="text-headline-sm text-on-surface">{titulo}</h2>
        {nota ? <p className="text-body-sm text-on-surface-variant">{nota}</p> : null}
      </div>
      {children}
    </section>
  );
}
