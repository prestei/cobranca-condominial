"use client";

import type { LucideIcon } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type ListagemRecorteTabItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Classes do círculo atrás do ícone (fundo + cor do traço). */
  iconBadgeClassName: string;
  activeBorderClassName: string;
  inactiveHoverClassName: string;
};

/** Recortes de listagem (ex.: por condomínio / por negociador) — cores fixas em todas as telas. */
export const listagemRecorteVisaoIconBadgeClassName = "bg-primary-fixed/50 text-primary-container";
export const listagemRecorteVisaoAbaAtivaBorderClassName = "border-brass";
export const listagemRecorteVisaoAbaInativaHoverClassName =
  "hover:border-brass/40 hover:bg-primary-fixed/15 hover:text-on-surface";

export function criarListagemRecorteVisaoTab(
  id: string,
  label: string,
  icon: LucideIcon,
): ListagemRecorteTabItem {
  return {
    id,
    label,
    icon,
    iconBadgeClassName: listagemRecorteVisaoIconBadgeClassName,
    activeBorderClassName: listagemRecorteVisaoAbaAtivaBorderClassName,
    inactiveHoverClassName: listagemRecorteVisaoAbaInativaHoverClassName,
  };
}

type Props = {
  items: ListagemRecorteTabItem[];
  value: string;
  onValueChange: (value: string) => void;
  defaultValue?: string;
  ariaLabel: string;
  className?: string;
  /** `card` = faixa de situação (largura total). `toolbar` = Por condomínio / Geral na mesma linha da exportação. */
  variant?: "card" | "toolbar";
};

function classesGatilho(
  item: ListagemRecorteTabItem,
  selecionado: boolean,
  variant: "card" | "toolbar",
) {
  const fundoAtivo = variant === "card" ? "!bg-surface-subtle/40" : "!bg-transparent";
  const hoverExtra =
    variant === "card" && !selecionado
      ? "motion-safe:hover:-translate-y-0.5 motion-safe:hover:shadow-md motion-safe:active:translate-y-0 motion-safe:active:shadow-sm"
      : "";
  const hoverFundoCard =
    variant === "card" && !selecionado ? "motion-safe:hover:bg-surface-subtle/55" : "";
  const transicao =
    variant === "card"
      ? "transition-[color,background-color,border-color,box-shadow,transform] duration-200 ease-out"
      : "transition-[color,background-color,border-color,box-shadow] duration-200 ease-out";
  const hoverToolbar = variant === "toolbar" ? "" : item.inactiveHoverClassName;
  const espacamentoCard =
    variant === "card"
      ? "flex-row gap-sm px-xs py-sm text-label-sm max-sm:justify-center max-sm:gap-0 sm:px-md sm:text-label-lg"
      : "gap-xs px-xs py-sm text-label-sm sm:gap-sm sm:px-md sm:py-sm sm:text-label-lg";
  return `group min-h-12 min-w-0 border-0 border-b-2 font-medium shadow-none ${espacamentoCard} ${transicao} focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brass [&>span:first-child_svg]:!text-current ${
    selecionado
      ? `${item.activeBorderClassName.replace(/\bborder-/g, "!border-")} !border-b-2 !text-on-surface [&_svg]:!text-current ${fundoAtivo}`
      : `border-transparent !border-b-2 ${
          variant === "toolbar" ? "!text-on-surface" : "text-on-surface-variant"
        } ${hoverToolbar} ${hoverFundoCard} ${hoverExtra}`
  }`;
}

/** Barra de recorte com ícone em círculo — padrão da listagem de inadimplência e filas agrupadas. */
export function ListagemRecorteTabs({
  items,
  value,
  onValueChange,
  defaultValue,
  ariaLabel,
  className,
  variant = "card",
}: Props) {
  const fallback = defaultValue ?? items[0]?.id ?? "";
  const valorControlado = items.some((item) => item.id === value) ? value : fallback;

  const gatilhos = items.map((item) => {
    const selecionado = valorControlado === item.id;
    return (
      <TabsTrigger
        key={item.id}
        value={item.id}
        title={item.label}
        aria-label={item.label}
        className={`inline-flex items-center justify-center ${classesGatilho(item, selecionado, variant)} min-w-0 flex-1 basis-0 ${
          variant === "toolbar" ? "sm:flex-none sm:basis-auto sm:min-w-[9.5rem]" : ""
        }`}
      >
        <span
          className={`flex size-8 shrink-0 items-center justify-center rounded-full [&_svg]:!text-current transition-[opacity,transform,box-shadow] duration-200 ease-out ${item.iconBadgeClassName} ${
            selecionado
              ? "opacity-100 shadow-sm"
              : variant === "card"
                ? "opacity-95 group-hover:scale-110 group-hover:opacity-100 group-hover:shadow-lg motion-safe:group-active:scale-105"
                : "opacity-100 shadow-sm"
          }`}
          aria-hidden
        >
          <Icon icon={item.icon} size="sm" />
        </span>
        <span
          className={
            variant === "card"
              ? "hidden min-w-0 truncate text-center leading-tight sm:inline sm:whitespace-nowrap"
              : "min-w-0 truncate"
          }
        >
          {item.label}
        </span>
      </TabsTrigger>
    );
  });

  return (
    <Tabs
      value={valorControlado}
      onValueChange={onValueChange}
      defaultValue={fallback}
      className={variant === "toolbar" ? `min-w-0 ${className ?? ""}` : className}
    >
      {variant === "toolbar" ? (
        <TabsList
          aria-label={ariaLabel}
          className="flex w-full min-w-0 flex-nowrap items-end gap-0 border-b-0 bg-transparent"
        >
          {gatilhos}
        </TabsList>
      ) : (
        <div
          className="min-w-0 overflow-hidden rounded-xl border border-border-subtle bg-surface-card shadow-card"
          role="presentation"
        >
          <TabsList aria-label={ariaLabel} className="flex w-full min-w-0 flex-nowrap gap-0 border-b-0 p-0">
            {gatilhos}
          </TabsList>
        </div>
      )}
    </Tabs>
  );
}