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
  return `group min-h-12 min-w-0 gap-sm border-0 border-b-2 px-md py-sm text-label-lg font-medium shadow-none ${transicao} focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brass [&>span:first-child_svg]:!text-current ${
    selecionado
      ? `${item.activeBorderClassName.replace(/\bborder-/g, "!border-")} !border-b-2 !text-on-surface ${fundoAtivo}`
      : `border-transparent !border-b-2 text-on-surface-variant ${hoverToolbar} ${hoverFundoCard} ${hoverExtra}`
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
        className={`inline-flex items-center justify-center ${classesGatilho(item, selecionado, variant)} ${
          variant === "toolbar" ? "flex-none sm:min-w-[9.5rem]" : "min-w-0 flex-1"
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
        <span className="whitespace-nowrap">{item.label}</span>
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
          className="flex w-full min-w-0 flex-wrap items-end gap-0 border-b-0 bg-transparent"
        >
          {gatilhos}
        </TabsList>
      ) : (
        <div
          className="overflow-x-auto overflow-y-hidden rounded-xl border border-border-subtle bg-surface-card shadow-card"
          role="presentation"
        >
          <TabsList aria-label={ariaLabel} className="flex w-full min-w-max flex-nowrap gap-0 border-b-0 p-0">
            {gatilhos}
          </TabsList>
        </div>
      )}
    </Tabs>
  );
}