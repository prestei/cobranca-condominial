/** Cabeçalho de acordeão de listagem agrupada — mesmo fundo do relatório de inadimplência por condomínio. */
export const listGroupAccordionToggleClassName =
  "flex w-full cursor-pointer items-center justify-between gap-md bg-surface-card px-md py-md text-left transition-[filter] hover:brightness-[0.98] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass";

/** Toggle do título «Filtros» — sem fundo; o cinza fica só no `FilterBar`. */
export const filtrosSectionToggleClassName =
  "flex w-full cursor-pointer items-center justify-between gap-md text-left focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass";

export const listGroupAccordionChevronClassName =
  "inline-flex size-8 shrink-0 items-center justify-center text-on-surface-variant";

/** Largura da coluna de ação / seta — deve coincidir com o último `<col>` da tabela embutida. */
export const listGroupAccordionActionColumn12 = "12%";
export const listGroupAccordionActionColumn13 = "13%";

/** Grade do cabeçalho (desktop), mesma coluna de ação da tabela. */
export function listGroupAccordionDesktopHeaderGridClassName(actionColumn: string) {
  return `grid w-full items-center bg-surface-card grid-cols-[minmax(0,1fr)_minmax(3.5rem,${actionColumn})]`;
}

/** Toggle em subgrid nas duas colunas — `pl-md` / `pr-md` iguais à tabela. */
export const listGroupAccordionDesktopToggleSubgridClassName =
  "col-span-2 grid min-w-0 w-full cursor-pointer grid-cols-subgrid items-center bg-surface-card py-md pl-md pr-md text-left transition-[filter] hover:brightness-[0.98] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass";

/** Desktop: seta alinhada à coluna de ação (mesma posição do menu ⋯). */
export const listGroupAccordionChevronDesktopClassName = "justify-self-end";

/** Corpo expandido do acordeão — desktop: tabela colada ao cabeçalho; mobile: recuo `px-md`. */
export const listGroupAccordionPanelClassName =
  "flex min-w-0 w-full flex-col gap-md border-t border-border-subtle px-md pb-md pt-md md:gap-0 md:px-0 md:pt-0";

/** Rodapé do painel (paginação) com o mesmo recuo do cabeçalho. */
export const listGroupAccordionPanelFooterClassName = "w-full px-md pt-md";

/** Tabela embutida no acordeão (sem borda/sombra/fundo próprio). */
export const listGroupEmbeddedTableContainerClassName =
  "w-full min-w-0 max-w-full !overflow-x-auto rounded-none border-0 bg-transparent shadow-none [&_thead_th:last-child]:!static [&_thead_th:last-child]:!right-auto [&_thead_th:last-child]:!z-auto [&_thead_th:last-child]:!border-l-0 [&_thead_th:last-child]:!w-auto [&_thead_th:last-child]:!min-w-0 [&_thead_th:last-child]:!pr-md [&_thead_th:last-child]:!text-end [&_tbody_td:last-child:not([colspan])]:!static [&_tbody_td:last-child:not([colspan])]:!right-auto [&_tbody_td:last-child:not([colspan])]:!z-auto [&_tbody_td:last-child:not([colspan])]:!border-l-0 [&_tbody_td:last-child:not([colspan])]:!w-auto [&_tbody_td:last-child:not([colspan])]:!min-w-0 [&_tbody_td:last-child:not([colspan])]:!pr-md [&_tbody_td:last-child:not([colspan])>div]:!justify-end";

/**
 * Variante cuja última coluna é conteúdo (ex.: Status), não ações —
 * alinha o título à esquerda, na mesma posição dos badges/células.
 */
export const listGroupEmbeddedTableContainerContentLastClassName =
  listGroupEmbeddedTableContainerClassName.replaceAll(
    "[&_thead_th:last-child]:!text-end",
    "[&_thead_th:last-child]:!text-start",
  );

/** Container do relatório financeiro embutido — scroll + cabeçalho sticky. */
export const inadimplenciaRelatorioEmbeddedTableContainerClassName = [
  "w-full min-w-0 max-w-full !rounded-none !border-0 bg-transparent !shadow-none",
  "max-h-[min(70vh,42rem)] !overflow-auto",
  "[&_tbody_td[colspan]]:!text-start [&_tbody_td[colspan]>div]:!justify-between",
].join(" ");

/** Mesmo layout embutido, sem altura máxima — paginação por unidade/lançamento na página. */
export const inadimplenciaRelatorioEmbeddedTableContainerPaginadoClassName = [
  "w-full min-w-0 max-w-full !rounded-none !border-0 bg-transparent !shadow-none",
  "[&_tbody_td[colspan]]:!text-start [&_tbody_td[colspan]>div]:!justify-between",
].join(" ");

/** Cabeçalho da tabela embutida fixo ao rolar o painel do condomínio. */
export const listGroupEmbeddedTableHeaderClassName =
  "[&_th]:sticky [&_th]:top-0 [&_th]:z-[1] [&_th]:bg-surface-subtle [&_th]:shadow-[inset_0_-1px_0_0_var(--color-border-subtle)]";

/** Cabeçalho do relatório financeiro de inadimplência — barra verde com texto claro. */
export const inadimplenciaRelatorioEmbeddedTableHeaderClassName =
  "!bg-primary-container [&_tr]:border-0 [&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:!border-0 [&_th]:!bg-primary-container [&_th]:!text-on-primary [&_th]:shadow-[0_1px_0_0_rgb(255_255_255/12%)] [&_th]:font-semibold";

/** Cabeçalho do card por condomínio (relatório financeiro). */
export const inadimplenciaRelatorioPanelHeaderToggleClassName =
  "flex w-full cursor-pointer items-center gap-md bg-surface-card px-md py-md text-left transition-[filter] hover:brightness-[0.98] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass min-[768px]:grid min-[768px]:grid-cols-[minmax(0,1fr)_auto_auto] min-[768px]:items-center";

/** Ícone do condomínio no relatório financeiro. */
export const inadimplenciaRelatorioCondominioIconClassName =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary";

/** Ícone da unidade no relatório financeiro. */
export const inadimplenciaRelatorioUnitIconClassName =
  "flex size-8 shrink-0 items-center justify-center rounded-md bg-gold-subtle text-brass";

/** Corpo do painel expandido — tabela colada ao cabeçalho (sem recuo superior). */
export const inadimplenciaRelatorioPanelBodyClassName =
  "flex min-w-0 w-full flex-col gap-0 border-t border-border-subtle px-md pb-md pt-0 md:px-0";

/** Ícone do condomínio no acordeão — círculo primário (relatório de inadimplência). */
export const listGroupAccordionCondominiumIconClassName =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary-container";

/** Mesmo tratamento visual do ícone de condomínio (fila por atendente, outros painéis). */
export const listGroupAccordionLeadIconClassName = listGroupAccordionCondominiumIconClassName;

/** Área rolável do relatório financeiro dentro do painel expandido. */
export const listGroupEmbeddedTableScrollClassName =
  "max-h-[min(70vh,42rem)] w-full min-w-0 overflow-auto";

export const listGroupEmbeddedTableRowClassName = "border-b border-border-subtle";

/** Célula colspan no corpo da tabela embutida (evita alinhar à direita como coluna de ações). */
export const listGroupEmbeddedTableFullWidthCellClassName =
  "!text-start [&>div]:!justify-start";

/** Espaço entre blocos de unidade no relatório financeiro. */
export const inadimplenciaRelatorioUnitSpacerRowClassName =
  "!border-b-0 border-0 hover:bg-transparent [&_td]:h-lg [&_td]:border-0 [&_td]:bg-transparent [&_td]:p-0";

const inadimplenciaUnitBlockInsetClassName =
  "[&_td:first-child]:pl-lg [&_td:last-child]:pr-lg";

const inadimplenciaUnitBlockSidesClassName =
  "[&_td:last-child]:border-r [&_td]:border-border-subtle/45";

/** Cabeçalho do bloco por unidade. */
export const inadimplenciaUnitGroupRowClassName = [
  "border-y-0 bg-gold-subtle/55 hover:bg-gold-subtle/55",
  inadimplenciaUnitBlockInsetClassName,
  inadimplenciaUnitBlockSidesClassName,
  "[&_td]:border-t [&_td:first-child]:rounded-tl-lg [&_td:last-child]:rounded-tr-lg",
].join(" ");

/** Lançamentos dentro do bloco de unidade. */
export const inadimplenciaUnitDebitoRowClassName = [
  "border-y-0 bg-surface-card hover:bg-gold-subtle/20",
  inadimplenciaUnitBlockInsetClassName,
  inadimplenciaUnitBlockSidesClassName,
].join(" ");

/** Subtotal do bloco de unidade. */
export const inadimplenciaUnitSubtotalRowClassName = [
  "border-y-0 bg-surface-container-low hover:bg-surface-container-low",
  inadimplenciaUnitBlockInsetClassName,
  inadimplenciaUnitBlockSidesClassName,
  "[&_td]:border-b [&_td:first-child]:rounded-bl-lg [&_td:last-child]:rounded-br-lg",
].join(" ");

/** Rodapé com total do condomínio / geral no relatório embutido. */
export const inadimplenciaRelatorioRodapeTotalRowClassName = "bg-gold-subtle hover:bg-gold-subtle";

/** Linha de débito no relatório — fundo claro e hover discreto. */
export const inadimplenciaDebitoRowClassName =
  "bg-surface-card hover:bg-gold-subtle/15";
