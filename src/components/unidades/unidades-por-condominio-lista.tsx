"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import {
  Building2,
  CalendarDays,
  ChevronDown,
  DoorOpen,
  HandCoins,
  Layers,
  Tag,
  User,
  UserRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import {
  inadimplenciaDebitoRowClassName,
  listGroupAccordionActionColumn13,
  listGroupAccordionChevronClassName,
  listGroupAccordionChevronDesktopClassName,
  listGroupAccordionCondominiumIconClassName,
  listGroupAccordionDesktopHeaderGridClassName,
  listGroupAccordionDesktopToggleSubgridClassName,
  listGroupAccordionLeadIconClassName,
  listGroupAccordionPanelClassName,
  listGroupAccordionPanelFooterClassName,
  listGroupAccordionToggleClassName,
  listGroupEmbeddedTableContainerClassName,
  listGroupEmbeddedTableHeaderClassName,
  listGroupEmbeddedTableScrollClassName,
} from "@/components/ui/list-group-accordion";
import { PAGE_SIZE, Pagination, paginacaoUmCondominio } from "@/components/ui/pagination";
import { useDebitosIncrementais } from "@/hooks/use-debitos-incrementais";
import { abrirSomente, usePaginaUmGrupo } from "@/hooks/use-pagina-um-grupo";
import {
  Table,
  TableActionsButton,
  TableActionsCell,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableMobileCard,
  TableMobileCardBody,
  TableMobileCardFooter,
  TableMobileCardHeader,
  TableMobileEmpty,
  TableMobileFooterDivider,
  TableMobileFooterItem,
  TableMobileList,
  TableMobileMetricGrid,
  TableMobileMetricTile,
  TableMobileSpotlight,
  TableMobileTitle,
  TableRow,
  type TableSortDirection,
} from "@/components/ui/table";
import { nomeCondominio, type Cadastros, type Unidade } from "@/data/catalogo";

export type UnidadeListagemSortKey =
  | "identificacao"
  | "responsavel"
  | "status"
  | "diasAtraso"
  | "situacao"
  | "debito"
  | "negociador";

export type GrupoUnidadesCondominio = {
  condominioId: number;
  nome: string;
  itens: Unidade[];
};

export type UnidadeLinhaAcao = {
  label: string;
  icon: typeof DoorOpen;
  onSelect: () => void;
  destructive?: boolean;
};

export function agruparUnidadesPorCondominio(itens: Unidade[], cadastros: Cadastros): GrupoUnidadesCondominio[] {
  const mapa = new Map<number, Unidade[]>();
  for (const item of itens) {
    const lista = mapa.get(item.condominioId) ?? [];
    lista.push(item);
    mapa.set(item.condominioId, lista);
  }

  return [...mapa.entries()]
    .map(([condominioId, lista]) => ({
      condominioId,
      nome: nomeCondominio(condominioId, cadastros),
      itens: [...lista].sort((a, b) => a.identificacao.localeCompare(b.identificacao, "pt-BR")),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

type TabelaProps = {
  itens: Unidade[];
  emptyState: ReactNode;
  badgeStatus: Record<string, "success" | "error">;
  renderResponsavel: (item: Unidade) => ReactNode;
  renderDiasAtraso: (item: Unidade) => ReactNode;
  renderSituacao: (item: Unidade) => ReactNode;
  renderDebito: (item: Unidade) => ReactNode;
  renderFaseOperacional: (item: Unidade) => ReactNode;
  renderNegociador: (item: Unidade) => ReactNode;
  renderResponsavelMobile?: (item: Unidade) => ReactNode;
  renderDiasAtrasoMobile?: (item: Unidade) => ReactNode;
  renderNegociadorMobile?: (item: Unidade) => ReactNode;
  acoes: (item: Unidade) => UnidadeLinhaAcao[];
  embutida?: boolean;
  pageOffset?: number;
  totalItens?: number;
  directionFor?: (key: UnidadeListagemSortKey) => TableSortDirection;
  onSort?: (key: UnidadeListagemSortKey) => void;
};

function TabelaDesktop({
  itens,
  emptyState,
  badgeStatus,
  renderResponsavel,
  renderDiasAtraso,
  renderSituacao,
  renderDebito,
  renderFaseOperacional,
  renderNegociador,
  acoes,
  embutida = false,
  directionFor,
  onSort,
}: TabelaProps) {
  const ordenavel = Boolean(directionFor && onSort);
  return (
    <Table
      aria-label="Unidades do condomínio"
      showExport={false}
      fitContainer
      containerClassName={embutida ? listGroupEmbeddedTableContainerClassName : undefined}
    >
      <colgroup>
        <col className="w-[12%]" />
        <col className="w-[20%]" />
        <col className="w-[9%]" />
        <col className="w-[11%]" />
        <col className="w-[15%]" />
        <col className="w-[9%]" />
        <col className="w-[12%]" />
        <col className="w-[9%]" />
        <col className="w-[7%]" />
      </colgroup>
      <TableHeader className={embutida ? listGroupEmbeddedTableHeaderClassName : undefined}>
        <TableRow className="border-border-subtle/50 hover:bg-transparent">
          <TableHead
            sortable={ordenavel}
            sortDirection={directionFor?.("identificacao") ?? "none"}
            onSort={() => onSort?.("identificacao")}
          >
            Unidade
          </TableHead>
          <TableHead
            sortable={ordenavel}
            sortDirection={directionFor?.("responsavel") ?? "none"}
            onSort={() => onSort?.("responsavel")}
          >
            Responsável
          </TableHead>
          <TableHead
            sortable={ordenavel}
            sortDirection={directionFor?.("status") ?? "none"}
            onSort={() => onSort?.("status")}
          >
            Cadastro
          </TableHead>
          <TableHead
            className="min-w-[7rem] whitespace-nowrap"
            sortable={ordenavel}
            sortDirection={directionFor?.("diasAtraso") ?? "none"}
            onSort={() => onSort?.("diasAtraso")}
          >
            Dias em atraso
          </TableHead>
          <TableHead
            sortable={ordenavel}
            sortDirection={directionFor?.("situacao") ?? "none"}
            onSort={() => onSort?.("situacao")}
          >
            Situações
          </TableHead>
          <TableHead
            sortable={ordenavel}
            sortDirection={directionFor?.("debito") ?? "none"}
            onSort={() => onSort?.("debito")}
          >
            Débito
          </TableHead>
          <TableHead>Operação</TableHead>
          <TableHead
            sortable={ordenavel}
            sortDirection={directionFor?.("negociador") ?? "none"}
            onSort={() => onSort?.("negociador")}
          >
            Negociador
          </TableHead>
          <TableHead actions />
        </TableRow>
      </TableHeader>
      <TableBody>
        {itens.length === 0 ? (
          <TableEmpty colSpan={9}>{emptyState}</TableEmpty>
        ) : (
          itens.map((item) => (
            <TableRow key={item.id} className={inadimplenciaDebitoRowClassName}>
              <TableCell className="max-w-0 align-middle font-medium">
                <div className="flex min-w-0 items-center gap-sm">
                  <span
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-card text-on-surface-variant"
                    aria-hidden="true"
                  >
                    <Icon icon={DoorOpen} size="sm" />
                  </span>
                  <span className="truncate">{item.identificacao}</span>
                </div>
              </TableCell>
              <TableCell className="max-w-0 align-middle">
                {renderResponsavel(item)}
              </TableCell>
              <TableCell className="align-middle">
                <Badge variant={badgeStatus[item.status] ?? "secondary"}>{item.status}</Badge>
              </TableCell>
              <TableCell className="align-middle whitespace-nowrap">
                {renderDiasAtraso(item)}
              </TableCell>
              <TableCell className="max-w-0 align-middle">
                {renderSituacao(item)}
              </TableCell>
              <TableCell className="max-w-0 align-middle">
                {renderDebito(item)}
              </TableCell>
              <TableCell className="max-w-0 align-middle">
                {renderFaseOperacional(item)}
              </TableCell>
              <TableCell className="max-w-0 align-middle whitespace-nowrap tabular-nums">
                {renderNegociador(item)}
              </TableCell>
              <TableActionsCell
                label={`Ações da unidade ${item.identificacao}`}
                actions={acoes(item)}
              />
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}

function TabelaMobile({
  itens,
  emptyState,
  badgeStatus,
  renderResponsavel,
  renderDiasAtraso,
  renderSituacao,
  renderDebito,
  renderFaseOperacional,
  renderNegociador,
  renderResponsavelMobile,
  renderDiasAtrasoMobile,
  renderNegociadorMobile,
  acoes,
  pageOffset = 0,
  totalItens = 0,
}: TabelaProps) {
  if (itens.length === 0) {
    return <TableMobileEmpty>{emptyState}</TableMobileEmpty>;
  }

  return (
    <TableMobileList aria-label="Unidades do condomínio">
      {itens.map((item, index) => {
        const responsavel = renderResponsavelMobile ?? renderResponsavel;
        const atraso = renderDiasAtrasoMobile ?? renderDiasAtraso;
        const negociador = renderNegociadorMobile ?? renderNegociador;
        const cadastroOk = badgeStatus[item.status] === "success";

        return (
          <TableMobileCard key={item.id} className="pb-sm">
            <TableMobileCardHeader>
              <span className={listGroupAccordionLeadIconClassName} aria-hidden="true">
                <Icon icon={DoorOpen} size="sm" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-x-sm gap-y-xs">
                  <TableMobileTitle className="min-w-0 flex-1 text-body-md font-semibold leading-snug">
                    {item.identificacao}
                  </TableMobileTitle>
                  {totalItens > 0 ? (
                    <span className="shrink-0 rounded-full border border-border-subtle bg-surface-subtle px-2 py-0.5 text-body-sm tabular-nums text-on-surface-variant">
                      {index + 1 + pageOffset} de {totalItens}
                    </span>
                  ) : null}
                </div>
              </div>
              <TableActionsButton label={`Ações da unidade ${item.identificacao}`} actions={acoes(item)} />
            </TableMobileCardHeader>
            <TableMobileCardBody className="flex flex-col gap-sm">
              <TableMobileSpotlight icon={User} label="Responsável">
                {responsavel(item)}
              </TableMobileSpotlight>
              <TableMobileMetricGrid>
                <TableMobileMetricTile icon={CalendarDays} label="Atraso">
                  {atraso(item)}
                </TableMobileMetricTile>
                <TableMobileMetricTile icon={Layers} label="Situação">
                  <div className="font-normal [&_.font-semibold]:font-semibold">{renderSituacao(item)}</div>
                </TableMobileMetricTile>
                <TableMobileMetricTile icon={HandCoins} label="Débito">
                  <span className="tabular-nums">{renderDebito(item)}</span>
                </TableMobileMetricTile>
                <TableMobileMetricTile icon={Tag} label="Operação">
                  <div className="font-normal">{renderFaseOperacional(item)}</div>
                </TableMobileMetricTile>
              </TableMobileMetricGrid>
              <TableMobileCardFooter>
                <TableMobileFooterItem icon={UserRound} label="Negociador">
                  {negociador(item)}
                </TableMobileFooterItem>
                <TableMobileFooterDivider />
                <TableMobileFooterItem label="Cadastro" statusDot={cadastroOk ? "success" : "error"}>
                  <Badge variant={badgeStatus[item.status] ?? "secondary"} className="w-fit font-medium">
                    {item.status}
                  </Badge>
                </TableMobileFooterItem>
              </TableMobileCardFooter>
            </TableMobileCardBody>
          </TableMobileCard>
        );
      })}
    </TableMobileList>
  );
}

function PainelCondominio({
  grupo,
  aberto,
  onToggle,
  variante,
  emptyState,
  badgeStatus,
  renderResponsavel,
  renderDiasAtraso,
  renderSituacao,
  renderDebito,
  renderFaseOperacional,
  renderNegociador,
  renderResponsavelMobile,
  renderDiasAtrasoMobile,
  renderNegociadorMobile,
  acoes,
  descricaoPrazoCondominio,
  directionFor,
  onSort,
}: {
  grupo: GrupoUnidadesCondominio;
  aberto: boolean;
  onToggle: () => void;
  variante: "desktop" | "mobile";
  emptyState: ReactNode;
  badgeStatus: Record<string, "success" | "error">;
  renderResponsavel: (item: Unidade) => ReactNode;
  renderDiasAtraso: (item: Unidade) => ReactNode;
  renderSituacao: (item: Unidade) => ReactNode;
  renderDebito: (item: Unidade) => ReactNode;
  renderFaseOperacional: (item: Unidade) => ReactNode;
  renderNegociador: (item: Unidade) => ReactNode;
  renderResponsavelMobile?: (item: Unidade) => ReactNode;
  renderDiasAtrasoMobile?: (item: Unidade) => ReactNode;
  renderNegociadorMobile?: (item: Unidade) => ReactNode;
  acoes: (item: Unidade) => UnidadeLinhaAcao[];
  descricaoPrazoCondominio?: (condominioId: number) => string | undefined;
  directionFor?: (key: UnidadeListagemSortKey) => TableSortDirection;
  onSort?: (key: UnidadeListagemSortKey) => void;
}) {
  const painelId = useId();
  const [page, setPage] = useState(1);
  const total = grupo.itens.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageItens = useMemo(
    () => grupo.itens.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [grupo.itens, currentPage],
  );

  useEffect(() => {
    setPage(1);
  }, [grupo.condominioId, total]);

  const ativas = grupo.itens.filter((item) => item.status === "Ativa").length;
  const linhaPrazo = descricaoPrazoCondominio?.(grupo.condominioId);

  const tituloResumo = (
    <span className="min-w-0">
      <span className="block truncate font-semibold text-on-surface">{grupo.nome}</span>
      <span className="mt-xs block text-body-sm font-normal text-on-surface-variant">
        {total} unidade{total === 1 ? "" : "s"}
        {ativas > 0 ? ` · ${ativas} ativa${ativas === 1 ? "" : "s"}` : ""}
        {linhaPrazo ? ` · ${linhaPrazo}` : ""}
      </span>
    </span>
  );

  const chevron = (
    <Icon icon={ChevronDown} size="sm" className={`transition-transform duration-200 ${aberto ? "rotate-180" : ""}`} />
  );

  const iconeCondominio = listGroupAccordionCondominiumIconClassName;

  return (
    <section className="overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card">
      <h3 className="text-label-lg text-on-surface">
        {variante === "desktop" ? (
          <div className={listGroupAccordionDesktopHeaderGridClassName(listGroupAccordionActionColumn13)}>
            <button
              type="button"
              className={listGroupAccordionDesktopToggleSubgridClassName}
              aria-expanded={aberto}
              aria-controls={painelId}
              onClick={onToggle}
            >
              <span className="flex min-w-0 items-center gap-sm">
                <span className={iconeCondominio} aria-hidden>
                  <Icon icon={Building2} size="sm" />
                </span>
                {tituloResumo}
              </span>
              <span className={`${listGroupAccordionChevronClassName} ${listGroupAccordionChevronDesktopClassName}`} aria-hidden>
                {chevron}
              </span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={listGroupAccordionToggleClassName}
            aria-expanded={aberto}
            aria-controls={painelId}
            onClick={onToggle}
          >
            <span className="flex min-w-0 items-center gap-sm">
              <span className={iconeCondominio} aria-hidden>
                <Icon icon={Building2} size="sm" />
              </span>
              {tituloResumo}
            </span>
            <span className={listGroupAccordionChevronClassName} aria-hidden>
              {chevron}
            </span>
          </button>
        )}
      </h3>
      {aberto ? (
        <div
          id={painelId}
          role="region"
          aria-label={`Unidades de ${grupo.nome}`}
          className={listGroupAccordionPanelClassName}
        >
          {variante === "desktop" ? (
            <div className={listGroupEmbeddedTableScrollClassName}>
              <TabelaDesktop
                itens={pageItens}
                emptyState={null}
                badgeStatus={badgeStatus}
                renderResponsavel={renderResponsavel}
                renderDiasAtraso={renderDiasAtraso}
                renderSituacao={renderSituacao}
                renderDebito={renderDebito}
                renderFaseOperacional={renderFaseOperacional}
                renderNegociador={renderNegociador}
                acoes={acoes}
                embutida
                directionFor={directionFor}
                onSort={onSort}
              />
            </div>
          ) : (
            <TabelaMobile
              itens={pageItens}
              emptyState={null}
              badgeStatus={badgeStatus}
              renderResponsavel={renderResponsavel}
              renderDiasAtraso={renderDiasAtraso}
              renderSituacao={renderSituacao}
              renderDebito={renderDebito}
              renderFaseOperacional={renderFaseOperacional}
              renderNegociador={renderNegociador}
              renderResponsavelMobile={renderResponsavelMobile}
              renderDiasAtrasoMobile={renderDiasAtrasoMobile}
              renderNegociadorMobile={renderNegociadorMobile}
              acoes={acoes}
              pageOffset={(currentPage - 1) * PAGE_SIZE}
              totalItens={total}
            />
          )}
          {total > 0 ? (
            <div className={listGroupAccordionPanelFooterClassName}>
              <Pagination page={currentPage} total={total} onPageChange={setPage} />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

type ListaProps = {
  grupos: GrupoUnidadesCondominio[];
  emptyState: ReactNode;
  variante: "desktop" | "mobile";
  badgeStatus: Record<string, "success" | "error">;
  renderResponsavel: (item: Unidade) => ReactNode;
  renderDiasAtraso: (item: Unidade) => ReactNode;
  renderSituacao: (item: Unidade) => ReactNode;
  renderDebito: (item: Unidade) => ReactNode;
  renderFaseOperacional: (item: Unidade) => ReactNode;
  renderNegociador: (item: Unidade) => ReactNode;
  renderResponsavelMobile?: (item: Unidade) => ReactNode;
  renderDiasAtrasoMobile?: (item: Unidade) => ReactNode;
  renderNegociadorMobile?: (item: Unidade) => ReactNode;
  acoes: (item: Unidade) => UnidadeLinhaAcao[];
  descricaoPrazoCondominio?: (condominioId: number) => string | undefined;
  directionFor?: (key: UnidadeListagemSortKey) => TableSortDirection;
  onSort?: (key: UnidadeListagemSortKey) => void;
};

export function UnidadesPorCondominioLista({
  grupos,
  emptyState,
  variante,
  badgeStatus,
  renderResponsavel,
  renderDiasAtraso,
  renderSituacao,
  renderDebito,
  renderFaseOperacional,
  renderNegociador,
  renderResponsavelMobile,
  renderDiasAtrasoMobile,
  renderNegociadorMobile,
  acoes,
  descricaoPrazoCondominio,
  directionFor,
  onSort,
}: ListaProps) {
  const pagina = usePaginaUmGrupo(grupos);
  const visiveis = pagina.visiveis;
  useDebitosIncrementais(
    grupos.map((item) => item.condominioId),
    visiveis[0]?.condominioId,
  );
  const [abertos, setAbertos] = useState<Set<number>>(() => new Set());

  const grupoVisivelId = visiveis[0]?.condominioId;
  useEffect(() => {
    setAbertos(abrirSomente(grupoVisivelId));
  }, [grupoVisivelId]);

  if (grupos.length === 0) {
    return (
      <div className="overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card">
        {emptyState}
      </div>
    );
  }

  function alternar(condominioId: number) {
    setAbertos((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(condominioId)) proximo.delete(condominioId);
      else proximo.add(condominioId);
      return proximo;
    });
  }

  return (
    <div className="flex flex-col gap-lg" aria-label="Unidades por condomínio">
      {visiveis.map((grupo) => (
        <PainelCondominio
          key={grupo.condominioId}
          grupo={grupo}
          aberto={abertos.has(grupo.condominioId)}
          onToggle={() => alternar(grupo.condominioId)}
          variante={variante}
          emptyState={emptyState}
          badgeStatus={badgeStatus}
          renderResponsavel={renderResponsavel}
          renderDiasAtraso={renderDiasAtraso}
          renderSituacao={renderSituacao}
          renderDebito={renderDebito}
          renderFaseOperacional={renderFaseOperacional}
          renderNegociador={renderNegociador}
          renderResponsavelMobile={renderResponsavelMobile}
          renderDiasAtrasoMobile={renderDiasAtrasoMobile}
          renderNegociadorMobile={renderNegociadorMobile}
          acoes={acoes}
          descricaoPrazoCondominio={descricaoPrazoCondominio}
          directionFor={directionFor}
          onSort={onSort}
        />
      ))}
      {pagina.total > 0 ? (
        <Pagination
          page={pagina.page}
          total={pagina.total}
          pageCount={pagina.pageCount}
          onPageChange={pagina.setPage}
          itemLabel={pagina.total === 1 ? "condomínio" : "condomínios"}
          {...paginacaoUmCondominio}
        />
      ) : null}
    </div>
  );
}
