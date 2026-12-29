"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Building2, ChevronDown, DoorOpen, Scale, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import {
  inadimplenciaDebitoRowClassName,
  listGroupAccordionActionColumn12,
  listGroupAccordionChevronClassName,
  listGroupAccordionChevronDesktopClassName,
  listGroupAccordionDesktopHeaderGridClassName,
  listGroupAccordionDesktopToggleSubgridClassName,
  listGroupAccordionLeadIconClassName,
  inadimplenciaRelatorioPanelBodyClassName,
  listGroupAccordionPanelFooterClassName,
  listGroupAccordionToggleClassName,
  listGroupEmbeddedTableContainerClassName,
  listGroupEmbeddedTableHeaderClassName,
  listGroupEmbeddedTableScrollClassName,
  inadimplenciaRelatorioUnitIconClassName,
  inadimplenciaRelatorioUnitSpacerRowClassName,
  inadimplenciaUnitDebitoRowClassName,
  inadimplenciaUnitGroupRowClassName,
} from "@/components/ui/list-group-accordion";
import { PAGE_SIZE, Pagination, paginacaoUmAdvogado, paginacaoUmCondominio } from "@/components/ui/pagination";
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
  TableMobileCardHeader,
  TableMobileEmpty,
  TableMobileList,
  TableMobileTitle,
  TableRow,
  type TableAction,
} from "@/components/ui/table";
import { formatarData, nomeCondominio, nomeUnidade, type Cadastros } from "@/data/catalogo";
import type { EncaminhamentoJuridicoDetalhe } from "@/shared/types/juridico";

const badgeStatus: Record<string, "success" | "secondary" | "error" | "neutral"> = {
  Encaminhado: "secondary",
  "Em análise": "secondary",
  "Documentação pendente": "neutral",
  "Aguardando decisão": "secondary",
  "Pronto para ajuizamento": "success",
  "Retornado à cobrança amigável": "neutral",
  Arquivado: "neutral",
};

export type GrupoJuridico = {
  id: string;
  nome: string;
  itens: EncaminhamentoJuridicoDetalhe[];
};

export type JuridicoLinhaAcao = TableAction;

export function agruparEncaminhamentosPorCondominio(
  itens: EncaminhamentoJuridicoDetalhe[],
  cadastros: Cadastros,
): GrupoJuridico[] {
  const mapa = new Map<number, EncaminhamentoJuridicoDetalhe[]>();
  for (const item of itens) {
    const lista = mapa.get(item.condominioId) ?? [];
    lista.push(item);
    mapa.set(item.condominioId, lista);
  }

  return [...mapa.entries()]
    .map(([condominioId, lista]) => ({
      id: String(condominioId),
      nome: nomeCondominio(condominioId, cadastros),
      itens: [...lista].sort((a, b) => b.encaminhadoEm.localeCompare(a.encaminhadoEm)),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export function agruparEncaminhamentosPorAdvogado(
  itens: EncaminhamentoJuridicoDetalhe[],
  cadastros: Cadastros,
): GrupoJuridico[] {
  const mapa = new Map<string, EncaminhamentoJuridicoDetalhe[]>();
  for (const item of itens) {
    const key = item.advogadoResponsavel?.trim() || "Sem advogado";
    const lista = mapa.get(key) ?? [];
    lista.push(item);
    mapa.set(key, lista);
  }

  return [...mapa.entries()]
    .map(([nome, lista]) => ({
      id: nome,
      nome,
      itens: [...lista].sort((a, b) => {
        const condo = nomeCondominio(a.condominioId, cadastros).localeCompare(
          nomeCondominio(b.condominioId, cadastros),
          "pt-BR",
        );
        if (condo !== 0) return condo;
        return b.encaminhadoEm.localeCompare(a.encaminhadoEm);
      }),
    }))
    .sort((a, b) => {
      if (a.id === "Sem advogado") return 1;
      if (b.id === "Sem advogado") return -1;
      return a.nome.localeCompare(b.nome, "pt-BR");
    });
}

function identificacaoUnidade(cadastros: Cadastros, unidadeId: number) {
  return cadastros.unidades.find((item) => item.id === unidadeId)?.identificacao?.trim() || nomeUnidade(unidadeId);
}

type GrupoUnidadeJuridico = {
  unidadeId: number;
  condominioId: number;
  identificacao: string;
  itens: EncaminhamentoJuridicoDetalhe[];
};

function agruparEncaminhamentosPorUnidadeNoGrupo(
  itens: EncaminhamentoJuridicoDetalhe[],
  cadastros: Cadastros,
): GrupoUnidadeJuridico[] {
  const mapa = new Map<number, EncaminhamentoJuridicoDetalhe[]>();
  for (const item of itens) {
    const lista = mapa.get(item.unidadeId) ?? [];
    lista.push(item);
    mapa.set(item.unidadeId, lista);
  }

  return [...mapa.entries()]
    .map(([unidadeId, lista]) => {
      const ordenados = [...lista].sort((a, b) => b.encaminhadoEm.localeCompare(a.encaminhadoEm));
      return {
        unidadeId,
        condominioId: ordenados[0].condominioId,
        identificacao: identificacaoUnidade(cadastros, unidadeId),
        itens: ordenados,
      };
    })
    .sort((a, b) => {
      const condo = nomeCondominio(a.condominioId, cadastros).localeCompare(
        nomeCondominio(b.condominioId, cadastros),
        "pt-BR",
      );
      if (condo !== 0) return condo;
      return a.identificacao.localeCompare(b.identificacao, "pt-BR");
    });
}

function rotuloEncaminhamento(
  item: EncaminhamentoJuridicoDetalhe,
  cadastros: Cadastros,
) {
  return `Unidade ${identificacaoUnidade(cadastros, item.unidadeId)} — ${nomeCondominio(item.condominioId, cadastros)}`;
}

type TabelaProps = {
  itens: EncaminhamentoJuridicoDetalhe[];
  unidades?: GrupoUnidadeJuridico[];
  modo: "condominio" | "advogado";
  cadastros: Cadastros;
  emptyState: ReactNode;
  acoesLinha: (item: EncaminhamentoJuridicoDetalhe) => JuridicoLinhaAcao[];
  embutida?: boolean;
  pageOffset?: number;
  totalItens?: number;
};

function TabelaDesktop({
  itens,
  unidades,
  modo,
  cadastros,
  emptyState,
  acoesLinha,
  embutida = false,
}: TabelaProps) {
  const agrupadoPorUnidade = modo === "advogado" && unidades != null && unidades.length > 0;
  const colSpan = agrupadoPorUnidade ? 4 : 6;

  function linhaEncaminhamento(item: EncaminhamentoJuridicoDetalhe, dentroUnidade: boolean) {
    return (
      <TableRow
        key={item.id}
        className={dentroUnidade ? inadimplenciaUnitDebitoRowClassName : inadimplenciaDebitoRowClassName}
      >
        <TableCell className="align-middle font-medium whitespace-nowrap">
          {formatarData(item.encaminhadoEm)}
        </TableCell>
        {!agrupadoPorUnidade && modo === "advogado" ? (
          <TableCell className="max-w-0 align-middle">
            <span className="block truncate">{nomeCondominio(item.condominioId, cadastros)}</span>
          </TableCell>
        ) : null}
        {!agrupadoPorUnidade ? (
          <TableCell className="align-middle font-medium">
            {identificacaoUnidade(cadastros, item.unidadeId)}
          </TableCell>
        ) : null}
        {modo === "condominio" ? (
          <TableCell className="max-w-0 align-middle">
            <span className="block truncate">{item.advogadoResponsavel}</span>
          </TableCell>
        ) : null}
        <TableCell className="align-middle">
          <div className="flex justify-start">
            <Badge variant={badgeStatus[item.status] ?? "secondary"}>{item.status}</Badge>
          </div>
        </TableCell>
        <TableCell align="right" className="align-middle tabular-nums">
          {item.documentos?.length ?? 0}
        </TableCell>
        <TableActionsCell
          label={`Ações do encaminhamento — ${rotuloEncaminhamento(item, cadastros)}`}
          actions={acoesLinha(item)}
        />
      </TableRow>
    );
  }

  const linhasCorpo: ReactNode[] = [];
  if (agrupadoPorUnidade) {
    for (let i = 0; i < unidades!.length; i++) {
      const grupo = unidades![i];
      const qtd = grupo.itens.length;
      linhasCorpo.push(
        <TableRow key={`u-${grupo.unidadeId}`} className={inadimplenciaUnitGroupRowClassName}>
          <TableCell colSpan={colSpan} className="max-w-0 py-sm text-left">
            <div className="flex min-w-0 items-center gap-sm">
              <span className={inadimplenciaRelatorioUnitIconClassName} aria-hidden>
                <Icon icon={DoorOpen} size="sm" />
              </span>
              <div className="min-w-0">
                <span className="block text-body-md font-semibold text-on-surface">
                  Unidade {grupo.identificacao}
                </span>
                <span className="mt-xs block truncate text-body-sm font-normal text-on-surface-variant">
                  {nomeCondominio(grupo.condominioId, cadastros)}
                  {qtd > 1 ? ` · ${qtd} encaminhamentos` : ""}
                </span>
              </div>
            </div>
          </TableCell>
        </TableRow>,
      );
      for (const item of grupo.itens) {
        linhasCorpo.push(linhaEncaminhamento(item, true));
      }
      if (i < unidades!.length - 1) {
        linhasCorpo.push(
          <TableRow key={`sp-${grupo.unidadeId}`} className={inadimplenciaRelatorioUnitSpacerRowClassName}>
            <TableCell colSpan={colSpan} aria-hidden />
          </TableRow>,
        );
      }
    }
  }

  return (
    <Table
      aria-label={modo === "advogado" ? "Encaminhamentos do advogado" : "Encaminhamentos do condomínio"}
      showExport={false}
      fitContainer
      containerClassName={embutida ? listGroupEmbeddedTableContainerClassName : undefined}
    >
      <colgroup>
        <col className="w-[17%]" />
        {!agrupadoPorUnidade && modo === "advogado" ? <col className="w-[22%]" /> : null}
        {!agrupadoPorUnidade ? <col className="w-[12%]" /> : null}
        {modo === "condominio" ? <col className="w-[20%]" /> : null}
        <col className="w-[20%]" />
        <col className="w-[10%]" />
      </colgroup>
      <TableHeader className={embutida ? listGroupEmbeddedTableHeaderClassName : undefined}>
        <TableRow className="border-border-subtle/50 hover:bg-transparent">
          <TableHead>Encaminhado</TableHead>
          {!agrupadoPorUnidade && modo === "advogado" ? (
            <TableHead className="min-w-[7rem]">Condomínio</TableHead>
          ) : null}
          {!agrupadoPorUnidade ? <TableHead>Unidade</TableHead> : null}
          {modo === "condominio" ? <TableHead>Advogado</TableHead> : null}
          <TableHead>Status</TableHead>
          <TableHead>Documentos</TableHead>
          <TableHead actions />
        </TableRow>
      </TableHeader>
      <TableBody>
        {itens.length === 0 && !agrupadoPorUnidade ? (
          <TableEmpty colSpan={colSpan}>{emptyState}</TableEmpty>
        ) : agrupadoPorUnidade ? (
          linhasCorpo
        ) : (
          itens.map((item) => linhaEncaminhamento(item, false))
        )}
      </TableBody>
    </Table>
  );
}

function TabelaMobile({
  itens,
  unidades,
  modo,
  cadastros,
  emptyState,
  acoesLinha,
  pageOffset = 0,
  totalItens = 0,
}: TabelaProps) {
  const agrupadoPorUnidade = modo === "advogado" && unidades != null && unidades.length > 0;

  if (!agrupadoPorUnidade && itens.length === 0) {
    return <TableMobileEmpty>{emptyState}</TableMobileEmpty>;
  }

  function cardEncaminhamento(
    item: EncaminhamentoJuridicoDetalhe,
    index: number,
    tituloLinha: string,
  ) {
    return (
      <TableMobileCard key={item.id}>
        <TableMobileCardHeader>
          <span className={listGroupAccordionLeadIconClassName} aria-hidden="true">
            <Icon icon={Scale} size="sm" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-x-sm gap-y-xs">
              <TableMobileTitle className="min-w-0 flex-1 text-body-md font-semibold leading-snug">
                {tituloLinha}
              </TableMobileTitle>
              {totalItens > 0 ? (
                <span className="shrink-0 rounded-full border border-border-subtle bg-surface-subtle px-2 py-0.5 text-body-sm tabular-nums text-on-surface-variant">
                  {index + 1 + pageOffset} de {totalItens}
                </span>
              ) : null}
            </div>
            <p className="mt-xs text-body-sm text-on-surface-variant">
              Encaminhado em {formatarData(item.encaminhadoEm)}
            </p>
          </div>
          <TableActionsButton
            label={`Ações do encaminhamento — ${rotuloEncaminhamento(item, cadastros)}`}
            actions={acoesLinha(item)}
          />
        </TableMobileCardHeader>
        <div className="mt-sm flex flex-col gap-sm border-t border-border-subtle/30 pt-sm">
          <div className="flex items-start justify-between gap-md">
            <div className="min-w-0">
              <p className="text-label-sm uppercase text-on-surface-variant">
                {modo === "advogado" ? "Condomínio" : "Advogado"}
              </p>
              <p className="text-body-md font-semibold text-on-surface">
                {modo === "advogado" ? nomeCondominio(item.condominioId, cadastros) : item.advogadoResponsavel}
              </p>
            </div>
            <Badge variant={badgeStatus[item.status] ?? "secondary"} className="shrink-0">
              {item.status}
            </Badge>
          </div>
          <div className="min-w-0">
            <p className="text-label-sm uppercase text-on-surface-variant">Documentos</p>
            <p className="text-body-md tabular-nums text-on-surface">{item.documentos?.length ?? 0}</p>
          </div>
        </div>
      </TableMobileCard>
    );
  }

  return (
    <TableMobileList
      aria-label={modo === "advogado" ? "Encaminhamentos do advogado" : "Encaminhamentos do condomínio"}
    >
      {agrupadoPorUnidade
        ? unidades!.flatMap((grupo, grupoIndex) => [
            <div
              key={`cab-${grupo.unidadeId}`}
              className="flex items-center gap-sm rounded-lg border border-border-subtle bg-gold-subtle/55 px-md py-sm"
            >
              <span className={inadimplenciaRelatorioUnitIconClassName} aria-hidden>
                <Icon icon={DoorOpen} size="sm" />
              </span>
              <div className="min-w-0">
                <p className="text-body-md font-semibold text-on-surface">Unidade {grupo.identificacao}</p>
                <p className="text-body-sm text-on-surface-variant">
                  {nomeCondominio(grupo.condominioId, cadastros)}
                  {grupo.itens.length > 1 ? ` · ${grupo.itens.length} encaminhamentos` : ""}
                </p>
              </div>
            </div>,
            ...grupo.itens.map((item, itemIndex) =>
              cardEncaminhamento(
                item,
                grupoIndex + itemIndex,
                formatarData(item.encaminhadoEm),
              ),
            ),
          ])
        : itens.map((item, index) =>
            cardEncaminhamento(
              item,
              index,
              modo === "advogado"
                ? `${nomeCondominio(item.condominioId, cadastros)} · Unidade ${identificacaoUnidade(cadastros, item.unidadeId)}`
                : `Unidade ${identificacaoUnidade(cadastros, item.unidadeId)}`,
            ),
          )}
    </TableMobileList>
  );
}

function PainelGrupo({
  grupo,
  modo,
  aberto,
  onToggle,
  cadastros,
  acoesLinha,
  variante,
}: {
  grupo: GrupoJuridico;
  modo: "condominio" | "advogado";
  aberto: boolean;
  onToggle: () => void;
  cadastros: Cadastros;
  acoesLinha: (item: EncaminhamentoJuridicoDetalhe) => JuridicoLinhaAcao[];
  variante: "desktop" | "mobile";
}) {
  const painelId = useId();
  const [page, setPage] = useState(1);
  const unidadesNoGrupo = useMemo(
    () => (modo === "advogado" ? agruparEncaminhamentosPorUnidadeNoGrupo(grupo.itens, cadastros) : null),
    [grupo.itens, cadastros, modo],
  );
  const paginarPorUnidade = modo === "advogado" && unidadesNoGrupo != null;
  const total = paginarPorUnidade ? unidadesNoGrupo.length : grupo.itens.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageUnidades = useMemo(
    () =>
      paginarPorUnidade
        ? unidadesNoGrupo!.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
        : undefined,
    [paginarPorUnidade, unidadesNoGrupo, currentPage],
  );
  const pageItens = useMemo(() => {
    if (paginarPorUnidade) {
      return pageUnidades!.flatMap((item) => item.itens);
    }
    return grupo.itens.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  }, [paginarPorUnidade, pageUnidades, grupo.itens, currentPage]);

  useEffect(() => {
    setPage(1);
  }, [grupo.id, total]);

  const emAnalise = grupo.itens.filter((item) => item.status === "Em análise").length;
  const IconeGrupo = modo === "advogado" ? User : Building2;

  const tituloResumo = (
    <span className="min-w-0">
      <span className="block truncate font-semibold text-on-surface">{grupo.nome}</span>
      <span className="mt-xs block text-body-sm font-normal text-on-surface-variant">
        {total} encaminhamento{total === 1 ? "" : "s"}
        {emAnalise > 0 ? ` · ${emAnalise} em análise` : ""}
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
                  <Icon icon={IconeGrupo} size="sm" />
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
                <Icon icon={IconeGrupo} size="sm" />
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
          aria-label={`Encaminhamentos de ${grupo.nome}`}
          className={inadimplenciaRelatorioPanelBodyClassName}
        >
          {variante === "desktop" ? (
            <div className={listGroupEmbeddedTableScrollClassName}>
              <TabelaDesktop
                itens={pageItens}
                unidades={pageUnidades}
                modo={modo}
                cadastros={cadastros}
                emptyState={null}
                acoesLinha={acoesLinha}
                embutida
              />
            </div>
          ) : (
            <TabelaMobile
              itens={pageItens}
              unidades={pageUnidades}
              modo={modo}
              cadastros={cadastros}
              emptyState={null}
              acoesLinha={acoesLinha}
              pageOffset={(currentPage - 1) * PAGE_SIZE}
              totalItens={paginarPorUnidade ? grupo.itens.length : total}
            />
          )}
          {total > 0 ? (
            <div className={`${listGroupAccordionPanelFooterClassName} mt-md`}>
              <Pagination page={currentPage} total={total} onPageChange={setPage} />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

type ListaProps = {
  grupos: GrupoJuridico[];
  modo: "condominio" | "advogado";
  cadastros: Cadastros;
  emptyState: ReactNode;
  acoesLinha: (item: EncaminhamentoJuridicoDetalhe) => JuridicoLinhaAcao[];
  variante: "desktop" | "mobile";
};

export function JuridicoPorGruposLista({
  grupos,
  modo,
  cadastros,
  emptyState,
  acoesLinha,
  variante,
}: ListaProps) {
  const pagina = usePaginaUmGrupo(grupos);
  const visiveis = pagina.visiveis;
  const idsCondominio =
    modo === "condominio"
      ? grupos.map((item) => Number(item.id)).filter((id) => Number.isFinite(id) && id > 0)
      : [];
  useDebitosIncrementais(
    idsCondominio,
    modo === "condominio" ? Number(visiveis[0]?.id) : undefined,
  );
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set());

  const grupoVisivelId = visiveis[0]?.id;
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

  function alternar(id: string) {
    setAbertos((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(id)) proximo.delete(id);
      else proximo.add(id);
      return proximo;
    });
  }

  return (
    <div
      className="flex flex-col gap-lg"
      aria-label={modo === "advogado" ? "Jurídico por advogado" : "Jurídico por condomínio"}
    >
      {visiveis.map((grupo) => (
        <PainelGrupo
          key={grupo.id}
          grupo={grupo}
          modo={modo}
          aberto={abertos.has(grupo.id)}
          onToggle={() => alternar(grupo.id)}
          cadastros={cadastros}
          acoesLinha={acoesLinha}
          variante={variante}
        />
      ))}
      {pagina.total > 0 ? (
        <Pagination
          page={pagina.page}
          total={pagina.total}
          pageCount={pagina.pageCount}
          onPageChange={pagina.setPage}
          itemLabel={
            modo === "condominio"
              ? pagina.total === 1
                ? "condomínio"
                : "condomínios"
              : pagina.total === 1
                ? "advogado"
                : "advogados"
          }
          {...(modo === "condominio" ? paginacaoUmCondominio : paginacaoUmAdvogado)}
        />
      ) : null}
    </div>
  );
}
