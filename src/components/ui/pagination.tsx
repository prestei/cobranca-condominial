"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

export const PAGE_SIZE = 20;

/** Um grupo por tela: anterior/próximo em vez de numeração de páginas. */
export const paginacaoUmCondominio = {
  navigationMode: "adjacent" as const,
  summaryMode: "total" as const,
  previousLabel: "Condomínio anterior",
  nextLabel: "Próximo condomínio",
};

export const paginacaoUmNegociador = {
  navigationMode: "adjacent" as const,
  summaryMode: "total" as const,
  previousLabel: "Negociador anterior",
  nextLabel: "Próximo negociador",
};

export const paginacaoUmAdvogado = {
  navigationMode: "adjacent" as const,
  summaryMode: "total" as const,
  previousLabel: "Advogado anterior",
  nextLabel: "Próximo advogado",
};

type PaginationProps = {
  page: number;
  total: number;
  onPageChange: (page: number) => void;
  pageSize?: number;
  /** Quando as páginas têm tamanho variável (ex.: agrupamento), informe a quantidade de páginas. */
  pageCount?: number;
  /** Sobrescreve o intervalo «de–até» exibido no resumo. */
  range?: { from: number; to: number };
  /** Texto após o total (ex.: «colaboradores» → «1–6 de 6 colaboradores»). */
  itemLabel?: string;
  /** `range` (padrão): intervalo na página; `total`: só o total com `itemLabel`. */
  summaryMode?: "range" | "total";
  /** `pages`: numeração; `adjacent`: só anterior e próximo (ex.: um condomínio por tela). */
  navigationMode?: "pages" | "adjacent";
  previousLabel?: string;
  nextLabel?: string;
};

function itemClass(current: boolean) {
  return [
    "inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-body-sm tabular-nums transition-colors",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass",
    "disabled:cursor-not-allowed disabled:opacity-40",
    current
      ? "bg-primary-container font-semibold text-on-primary"
      : "text-on-surface-variant hover:bg-surface-subtle hover:text-on-surface",
  ].join(" ");
}

export function Pagination({
  page,
  total,
  onPageChange,
  pageSize = PAGE_SIZE,
  pageCount: pageCountInformado,
  range: rangeInformado,
  itemLabel,
  summaryMode = "range",
  navigationMode = "pages",
  previousLabel = "Anterior",
  nextLabel = "Próximo",
}: PaginationProps) {
  const pageCount = Math.max(1, pageCountInformado ?? Math.ceil(total / pageSize));
  const current = Math.min(Math.max(page, 1), pageCount);
  const from =
    rangeInformado?.from ?? (total === 0 ? 0 : (current - 1) * pageSize + 1);
  const to = rangeInformado?.to ?? Math.min(current * pageSize, total);

  const resumo =
    summaryMode === "total" && navigationMode === "adjacent" && pageCount > 1
      ? `${current} de ${pageCount}${itemLabel ? ` ${itemLabel}` : ""}`
      : summaryMode === "total"
        ? `${total}${itemLabel ? ` ${itemLabel}` : ""}`
        : `${from}–${to} de ${total}${itemLabel ? ` ${itemLabel}` : ""}`;

  if (navigationMode === "adjacent") {
    return (
      <nav
        aria-label="Paginação"
        className="flex flex-col items-stretch gap-sm min-[768px]:flex-row min-[768px]:items-center min-[768px]:justify-between"
      >
        <p className="text-body-sm text-on-surface-variant tabular-nums">{resumo}</p>
        <div className="flex flex-row gap-sm">
          <Button
            type="button"
            variant="surface"
            size="sm"
            className="min-w-0 flex-1 min-[768px]:w-auto min-[768px]:flex-none"
            disabled={pageCount <= 1 || current <= 1}
            onClick={() => onPageChange(current - 1)}
          >
            <Icon icon={ChevronLeft} size="sm" />
            {previousLabel}
          </Button>
          <Button
            type="button"
            variant="surface"
            size="sm"
            className="min-w-0 flex-1 min-[768px]:w-auto min-[768px]:flex-none"
            disabled={pageCount <= 1 || current >= pageCount}
            onClick={() => onPageChange(current + 1)}
          >
            {nextLabel}
            <Icon icon={ChevronRight} size="sm" />
          </Button>
        </div>
      </nav>
    );
  }

  const pages: Array<number | "gap"> = [];
  if (pageCount <= 7) {
    for (let number = 1; number <= pageCount; number += 1) pages.push(number);
  } else {
    const start = Math.max(2, current - 1);
    const end = Math.min(pageCount - 1, current + 1);
    pages.push(1);
    if (start > 2) pages.push("gap");
    for (let number = start; number <= end; number += 1) pages.push(number);
    if (end < pageCount - 1) pages.push("gap");
    pages.push(pageCount);
  }

  return (
    <nav
      aria-label="Paginação"
      className="flex flex-col items-end gap-sm min-[768px]:flex-row min-[768px]:items-center min-[768px]:justify-between"
    >
      <p className="text-body-sm text-on-surface-variant tabular-nums">{resumo}</p>
      <div className="flex items-center gap-xs">
        <button
          type="button"
          className={itemClass(false)}
          disabled={current <= 1}
          aria-label="Página anterior"
          onClick={() => onPageChange(current - 1)}
        >
          <Icon icon={ChevronLeft} size="sm" />
        </button>
        {pages.map((item, index) =>
          item === "gap" ? (
            <span key={`gap-${index}`} className="px-xs text-body-sm text-on-surface-variant" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className={itemClass(item === current)}
              aria-label={`Página ${item}`}
              aria-current={item === current ? "page" : undefined}
              onClick={() => onPageChange(item)}
            >
              {item}
            </button>
          ),
        )}
        <button
          type="button"
          className={itemClass(false)}
          disabled={current >= pageCount}
          aria-label="Próxima página"
          onClick={() => onPageChange(current + 1)}
        >
          <Icon icon={ChevronRight} size="sm" />
        </button>
      </div>
    </nav>
  );
}
