import type { ReactNode } from "react";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { Icon } from "@/components/ui/icon";

/** Mantido por compatibilidade; a faixa lateral não é mais renderizada (padrão visual unificado). */
export type CardMetricAccent = "primary" | "brass" | "critical" | "tertiary";

export type CardMetricTendencia = {
  texto: string;
  direcao: "subiu" | "desceu" | "neutro";
};

type CardMetricProps = {
  icon: ReactNode;
  iconClassName: string;
  /** @deprecated Sem efeito visual — cards seguem o padrão sem faixa lateral. */
  accent?: CardMetricAccent;
  /** Título curto do indicador (ex.: "Valor atualizado em aberto"). */
  rotulo?: string;
  /** Número ou valor principal — exibido em destaque acima do rótulo. */
  valor?: ReactNode;
  /** Uma linha explicando o que o número significa. */
  detalhe?: string;
  /** Variação no período (layout `resumo` na home administrativa). */
  tendencia?: CardMetricTendencia;
  /** `resumo`: rótulo → valor → tendência; ícone circular. */
  variant?: "padrao" | "resumo";
  /** Layout legado: conteúdo livre (preferir `rotulo` + `valor`). */
  children?: ReactNode;
  className?: string;
  onClick?: () => void;
  /** Rótulo de acessibilidade quando o card é clicável. */
  ariaLabel?: string;
};

const tendenciaClass: Record<CardMetricTendencia["direcao"], string> = {
  subiu: "text-status-settled",
  desceu: "text-primary-container",
  neutro: "text-on-surface-variant",
};

export function CardMetric({
  icon,
  iconClassName,
  rotulo,
  valor,
  detalhe,
  tendencia,
  variant = "padrao",
  children,
  className,
  onClick,
  ariaLabel,
}: CardMetricProps) {
  const interativo = Boolean(onClick);
  const resumo = variant === "resumo";
  const articleClassName = [
    resumo
      ? "flex h-full w-full min-w-0 flex-col rounded-2xl border border-border-subtle bg-surface-card p-lg shadow-card"
      : "flex h-full w-full min-w-0 items-start gap-md rounded-xl border border-border-subtle bg-surface-card p-md shadow-card",
    interativo
      ? "cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
      : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const modoIndicador = rotulo !== undefined && valor !== undefined;

  return (
    <article
      className={articleClassName}
      onClick={onClick}
      onKeyDown={
        interativo
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      role={interativo ? "button" : undefined}
      tabIndex={interativo ? 0 : undefined}
      aria-label={interativo ? ariaLabel ?? (modoIndicador ? String(rotulo) : undefined) : undefined}
    >
      {modoIndicador && resumo ? (
        <div className="flex min-w-0 flex-1 items-start gap-md">
          <div
            className={`flex size-11 shrink-0 items-center justify-center rounded-full ${iconClassName}`}
            aria-hidden="true"
          >
            {icon}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="text-metric tabular-nums text-on-surface">{valor}</p>
            <p className="text-body-sm leading-snug text-on-surface-variant">{rotulo}</p>
            {tendencia ? (
              <p className={`mt-0.5 inline-flex flex-wrap items-center gap-x-1 text-body-sm ${tendenciaClass[tendencia.direcao]}`}>
                {tendencia.direcao === "subiu" ? (
                  <Icon icon={TrendingUp} size="sm" className="shrink-0" />
                ) : tendencia.direcao === "desceu" ? (
                  <Icon icon={TrendingDown} size="sm" className="shrink-0" />
                ) : (
                  <Icon icon={Minus} size="sm" className="shrink-0" />
                )}
                <span className="font-semibold">{tendencia.texto}</span>
                {tendencia.direcao !== "neutro" ? (
                  <span className="font-normal text-on-surface-variant">em relação ao período anterior</span>
                ) : null}
              </p>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          <div
            className={`flex shrink-0 items-center justify-center size-9 rounded-lg ${iconClassName}`}
            aria-hidden="true"
          >
            {icon}
          </div>
          {modoIndicador ? (
            <div className="flex min-w-0 flex-1 flex-col gap-xs">
              <p className="text-metric tabular-nums text-on-surface">{valor}</p>
              <p className="text-body-md leading-snug text-pretty text-on-surface [overflow-wrap:normal] [word-break:normal]">
                {rotulo}
              </p>
              {detalhe ? (
                <p className="text-body-sm leading-snug text-pretty text-on-surface-variant [overflow-wrap:normal] [word-break:normal]">
                  {detalhe}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="min-w-0 flex-1">{children}</div>
          )}
        </>
      )}
    </article>
  );
}
