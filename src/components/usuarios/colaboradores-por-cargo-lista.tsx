"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Briefcase, Calendar, ChevronDown, Mail } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import {
  inadimplenciaDebitoRowClassName,
  listGroupAccordionActionColumn12,
  listGroupAccordionChevronClassName,
  listGroupAccordionChevronDesktopClassName,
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
import { PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { abrirSomente, usePaginaUmGrupo } from "@/hooks/use-pagina-um-grupo";
import {
  Table,
  TableActionsCell,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
  tableMobileListGutterClassName,
  type TableAction,
} from "@/components/ui/table";
import { formatarData, iniciaisNome, type Cadastros, type Usuario } from "@/data/catalogo";

export type GrupoColaboradoresCargo = {
  cargoId: number;
  nome: string;
  itens: Usuario[];
};

export function agruparColaboradoresPorCargo(
  itens: Usuario[],
  cadastros: Cadastros,
  nomeCargo: (cargoId: number, cadastros: Cadastros) => string,
): GrupoColaboradoresCargo[] {
  const mapa = new Map<number, Usuario[]>();
  for (const item of itens) {
    const lista = mapa.get(item.cargoId) ?? [];
    lista.push(item);
    mapa.set(item.cargoId, lista);
  }

  return [...mapa.entries()]
    .map(([cargoId, lista]) => ({
      cargoId,
      nome: nomeCargo(cargoId, cadastros),
      itens: [...lista].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

type TabelaProps = {
  itens: Usuario[];
  emptyState: ReactNode;
  rotuloRe: (item: Usuario) => string;
  renderSituacao: (item: Usuario) => ReactNode;
  acoes: (item: Usuario) => TableAction[];
  embutida?: boolean;
};

function TabelaDesktop({
  itens,
  emptyState,
  rotuloRe,
  renderSituacao,
  acoes,
  embutida = false,
}: TabelaProps) {
  return (
    <Table
      aria-label="Colaboradores do cargo"
      showExport={false}
      fitContainer
      containerClassName={embutida ? listGroupEmbeddedTableContainerClassName : undefined}
    >
      <colgroup>
        <col className="min-w-[12rem] w-[32%]" />
        <col className="w-[16%]" />
        <col className="w-[28%]" />
        <col className="w-[18%]" />
        <col className="w-[6%]" />
      </colgroup>
      <TableHeader className={embutida ? listGroupEmbeddedTableHeaderClassName : undefined}>
        <TableRow className="border-border-subtle/50 hover:bg-transparent">
          <TableHead>Nome</TableHead>
          <TableHead>Situação</TableHead>
          <TableHead>Contato</TableHead>
          <TableHead>Último acesso</TableHead>
          <TableHead actions />
        </TableRow>
      </TableHeader>
      <TableBody>
        {itens.length === 0 ? (
          <TableEmpty colSpan={5}>{emptyState}</TableEmpty>
        ) : (
          itens.map((item) => (
            <TableRow key={item.id} className={inadimplenciaDebitoRowClassName}>
              <TableCell className="!align-middle py-md">
                <div className="flex min-w-0 items-center gap-sm">
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-fixed/45 text-label-md font-semibold text-primary-container"
                    aria-hidden="true"
                  >
                    {iniciaisNome(item.nome)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-on-surface">{item.nome}</p>
                    <p className="truncate text-body-sm text-on-surface-variant">{rotuloRe(item)}</p>
                  </div>
                </div>
              </TableCell>
              <TableCell className="!align-middle py-md">
                <div className="flex justify-start">{renderSituacao(item)}</div>
              </TableCell>
              <TableCell className="!align-middle py-md">
                <div className="flex min-w-0 items-center justify-start gap-sm text-on-surface">
                  <Icon icon={Mail} size="sm" className="shrink-0 text-on-surface-variant" aria-hidden />
                  <span className="min-w-0 max-w-full truncate">{item.email.trim() || "—"}</span>
                </div>
              </TableCell>
              <TableCell className="!align-middle py-md text-on-surface-variant">
                <span className="inline-flex items-center justify-start gap-sm">
                  <Icon icon={Calendar} size="sm" className="shrink-0 text-on-surface-variant" aria-hidden />
                  {item.ultimoAcessoEm?.trim() ? formatarData(item.ultimoAcessoEm) : "—"}
                </span>
              </TableCell>
              <TableActionsCell label={`Ações de ${item.nome}`} actions={acoes(item)} className="!align-middle py-md" />
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}

function PainelCargo({
  grupo,
  aberto,
  onToggle,
  variante,
  emptyState,
  rotuloRe,
  renderSituacao,
  acoes,
}: {
  grupo: GrupoColaboradoresCargo;
  aberto: boolean;
  onToggle: () => void;
  variante: "desktop" | "mobile";
  emptyState: ReactNode;
  rotuloRe: (item: Usuario) => string;
  renderSituacao: (item: Usuario) => ReactNode;
  acoes: (item: Usuario) => TableAction[];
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
  }, [grupo.cargoId, total]);

  const ativos = grupo.itens.filter((item) => item.ativo !== false).length;

  const tituloResumo = (
    <span className="min-w-0">
      <span className="block truncate font-semibold text-on-surface">{grupo.nome}</span>
      <span className="mt-xs block text-body-sm font-normal text-on-surface-variant">
        {total} colaborador{total === 1 ? "" : "es"}
        {ativos > 0 ? ` · ${ativos} ativo${ativos === 1 ? "" : "s"}` : ""}
      </span>
    </span>
  );

  const chevron = (
    <Icon icon={ChevronDown} size="sm" className={`transition-transform duration-200 ${aberto ? "rotate-180" : ""}`} />
  );

  return (
    <section className="overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card">
      <h3 className="text-label-lg text-on-surface">
        {variante === "desktop" ? (
          <div className={listGroupAccordionDesktopHeaderGridClassName(listGroupAccordionActionColumn12)}>
            <button
              type="button"
              className={listGroupAccordionDesktopToggleSubgridClassName}
              aria-expanded={aberto}
              aria-controls={painelId}
              onClick={onToggle}
            >
              <span className="flex min-w-0 items-center gap-sm">
                <span className={listGroupAccordionLeadIconClassName} aria-hidden>
                  <Icon icon={Briefcase} size="sm" />
                </span>
                {tituloResumo}
              </span>
              <span
                className={`${listGroupAccordionChevronClassName} ${listGroupAccordionChevronDesktopClassName}`}
                aria-hidden
              >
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
              <span className={listGroupAccordionLeadIconClassName} aria-hidden>
                <Icon icon={Briefcase} size="sm" />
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
          aria-label={`Colaboradores — ${grupo.nome}`}
          className={listGroupAccordionPanelClassName}
        >
          {variante === "desktop" ? (
            <div className={listGroupEmbeddedTableScrollClassName}>
              <TabelaDesktop
                itens={pageItens}
                emptyState={null}
                rotuloRe={rotuloRe}
                renderSituacao={renderSituacao}
                acoes={acoes}
                embutida
              />
            </div>
          ) : (
            <div className={listGroupEmbeddedTableScrollClassName}>
              <TabelaDesktop
                itens={pageItens}
                emptyState={null}
                rotuloRe={rotuloRe}
                renderSituacao={renderSituacao}
                acoes={acoes}
                embutida
              />
            </div>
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
  grupos: GrupoColaboradoresCargo[];
  emptyState: ReactNode;
  variante: "desktop" | "mobile";
  rotuloRe: (item: Usuario) => string;
  renderSituacao: (item: Usuario) => ReactNode;
  acoes: (item: Usuario) => TableAction[];
};

export function ColaboradoresPorCargoLista({
  grupos,
  emptyState,
  variante,
  rotuloRe,
  renderSituacao,
  acoes,
}: ListaProps) {
  const pagina = usePaginaUmGrupo(grupos);
  const visiveis = pagina.visiveis;
  const [abertos, setAbertos] = useState<Set<number>>(() => new Set());

  const grupoVisivelId = visiveis[0]?.cargoId;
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

  function alternar(cargoId: number) {
    setAbertos((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(cargoId)) proximo.delete(cargoId);
      else proximo.add(cargoId);
      return proximo;
    });
  }

  return (
    <div className={`flex flex-col gap-lg ${tableMobileListGutterClassName}`} aria-label="Colaboradores por cargo">
      {visiveis.map((grupo) => (
        <PainelCargo
          key={grupo.cargoId}
          grupo={grupo}
          aberto={abertos.has(grupo.cargoId)}
          onToggle={() => alternar(grupo.cargoId)}
          variante={variante}
          emptyState={emptyState}
          rotuloRe={rotuloRe}
          renderSituacao={renderSituacao}
          acoes={acoes}
        />
      ))}
      {pagina.total > 0 ? (
        <Pagination
          page={pagina.page}
          total={pagina.total}
          pageCount={pagina.pageCount}
          onPageChange={pagina.setPage}
          itemLabel={pagina.total === 1 ? "cargo" : "cargos"}
          summaryMode="total"
        />
      ) : null}
    </div>
  );
}