"use client";

import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BotaoExpandirDebitosFila,
  CelulaInadimplenciaExpansivel,
} from "@/components/atendimentos/celula-inadimplencia-expansivel";
import { FilaInadimplenciaDebitosExpandido } from "@/components/atendimentos/fila-inadimplencia-debitos-expandido";
import { Building2, CalendarClock, ChevronDown, ListOrdered, User } from "lucide-react";
import { AtalhosContatoAtendente } from "@/components/atendimentos/atalhos-contato-atendente";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
} from "@/components/ui/table";
import { formatarData, nomeCondominio, type Cadastros } from "@/data/catalogo";
import type { CanalAtalhoContato } from "@/lib/contato-responsavel";
import { FilaNegociacaoIndicador } from "@/components/atendimentos/fila-negociacao-indicador";
import {
  formatarDataHoraUltimoAtendimentoFila,
  formatarProximoRetorno,
  rotuloIdentificacaoUnidade,
  rotuloSituacaoFila,
  variantBadgeSituacaoFila,
} from "@/shared/lib/fila-helpers";
import type { FilaCobrancaItem } from "@/shared/types/fila";

export type GrupoFila = {
  id: number;
  nome: string;
  itens: FilaCobrancaItem[];
};

export type FilaLinhaAcao = {
  label: string;
  icon: typeof ListOrdered;
  onSelect: () => void;
  destructive?: boolean;
};

function rotuloUnidade(item: FilaCobrancaItem) {
  return rotuloIdentificacaoUnidade(item.identificacao, item.bloco, { separador: " - " });
}

function tituloCobrancaMobile(item: FilaCobrancaItem, modo: "condominio" | "atendente", cadastros: Cadastros) {
  if (modo === "condominio") return rotuloUnidade(item);
  return `${nomeCondominio(item.condominioId, cadastros)} - ${rotuloUnidade(item)}`;
}

function CelulaProximoRetorno({ data }: { data: string | null }) {
  const texto = formatarProximoRetorno(data);
  if (!data?.trim() || texto === "—") {
    return <span className="text-on-surface-variant">—</span>;
  }
  return (
    <span className="inline-flex items-center gap-sm text-body-md text-on-surface">
      <CalendarClock className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
      {texto}
    </span>
  );
}

export function agruparFilaPorCondominio(itens: FilaCobrancaItem[], cadastros: Cadastros): GrupoFila[] {
  const mapa = new Map<number, FilaCobrancaItem[]>();
  for (const item of itens) {
    const lista = mapa.get(item.condominioId) ?? [];
    lista.push(item);
    mapa.set(item.condominioId, lista);
  }

  return [...mapa.entries()]
    .map(([condominioId, lista]) => ({
      id: condominioId,
      nome: nomeCondominio(condominioId, cadastros),
      itens: [...lista].sort((a, b) => rotuloUnidade(a).localeCompare(rotuloUnidade(b), "pt-BR")),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export function agruparFilaPorAtendente(itens: FilaCobrancaItem[], cadastros: Cadastros): GrupoFila[] {
  const mapa = new Map<number, FilaCobrancaItem[]>();
  for (const item of itens) {
    const key = item.atendenteId ?? 0;
    const lista = mapa.get(key) ?? [];
    lista.push(item);
    mapa.set(key, lista);
  }

  return [...mapa.entries()]
    .map(([atendenteId, lista]) => {
      const amostra = lista[0];
      const nome =
        atendenteId === 0
          ? "Sem responsável"
          : [amostra?.nomeAtendente?.trim(), amostra?.codigoRe?.trim() || null]
              .filter(Boolean)
              .join(" · ") || `Negociador #${atendenteId}`;
      return {
        id: atendenteId,
        nome,
        itens: [...lista].sort((a, b) => {
          const condo = nomeCondominio(a.condominioId, cadastros).localeCompare(
            nomeCondominio(b.condominioId, cadastros),
            "pt-BR",
          );
          if (condo !== 0) return condo;
          return rotuloUnidade(a).localeCompare(rotuloUnidade(b), "pt-BR");
        }),
      };
    })
    .sort((a, b) => {
      if (a.id === 0) return 1;
      if (b.id === 0) return -1;
      return a.nome.localeCompare(b.nome, "pt-BR");
    });
}

/** Larguras fixas iguais em todos os painéis por condomínio para alinhar colunas na vertical. */
function ColgroupFilaDesktop({
  modo,
  visaoGeral,
  mostraContato,
}: {
  modo: "condominio" | "atendente";
  visaoGeral: boolean;
  mostraContato: boolean;
}) {
  if (visaoGeral && modo === "condominio") {
    return (
      <colgroup>
        <col className="w-[4%]" />
        <col className="w-[11%]" />
        <col className="w-[14%]" />
        <col className="w-[16%]" />
        <col className="w-[12%]" />
        <col className="w-[14%]" />
        <col className="w-[14%]" />
        <col className="w-[15%]" />
      </colgroup>
    );
  }
  if (visaoGeral && modo === "atendente") {
    return (
      <colgroup>
        <col className="w-[4%]" />
        <col className="w-[14%]" />
        <col className="w-[11%]" />
        <col className="w-[14%]" />
        <col className="w-[16%]" />
        <col className="w-[14%]" />
        <col className="w-[14%]" />
        <col className="w-[13%]" />
      </colgroup>
    );
  }
  if (!visaoGeral && modo === "condominio") {
    return (
      <colgroup>
        <col className="w-[4%]" />
        <col className="w-[11%]" />
        <col className="w-[14%]" />
        <col className="w-[16%]" />
        <col className="w-[16%]" />
        <col className="w-[14%]" />
        <col className="w-[13%]" />
        <col className="w-[9%]" />
      </colgroup>
    );
  }
  if (mostraContato) {
    return (
      <colgroup>
        <col className="w-[4%]" />
        <col className="w-[12%]" />
        <col className="w-[10%]" />
        <col className="w-[13%]" />
        <col className="w-[15%]" />
        <col className="w-[15%]" />
        <col className="w-[13%]" />
        <col className="w-[10%]" />
        <col className="w-[5%]" />
      </colgroup>
    );
  }
  return (
    <colgroup>
      <col className="w-[4%]" />
      <col className="w-[13%]" />
      <col className="w-[11%]" />
      <col className="w-[14%]" />
      <col className="w-[16%]" />
      <col className="w-[14%]" />
      <col className="w-[13%]" />
      <col className="w-[13%]" />
    </colgroup>
  );
}

type TabelaProps = {
  itens: FilaCobrancaItem[];
  modo: "condominio" | "atendente";
  cadastros: Cadastros;
  emptyState: ReactNode;
  visaoGeral: boolean;
  selecionadas: Set<number>;
  destaqueUnidadeId: number | null;
  onToggleUnidade: (unidadeId: number, checked: boolean) => void;
  acoesLinha: (item: FilaCobrancaItem) => FilaLinhaAcao[];
  onIniciarCanal?: (unidadeId: number, canal: Extract<CanalAtalhoContato, "WhatsApp" | "E-mail">) => void;
  embutida?: boolean;
  pageOffset?: number;
  totalItens?: number;
  onPropostaComDebitos?: (item: FilaCobrancaItem, debitoIds: number[]) => void;
  onVerDetalhesUnidade?: (item: FilaCobrancaItem) => void;
  podeProposta?: boolean;
};

function TabelaDesktop({
  itens,
  modo,
  cadastros,
  emptyState,
  visaoGeral,
  selecionadas,
  destaqueUnidadeId,
  onToggleUnidade,
  acoesLinha,
  onIniciarCanal,
  embutida = false,
  onPropostaComDebitos,
  onVerDetalhesUnidade,
  podeProposta = false,
}: TabelaProps) {
  const [expandidas, setExpandidas] = useState<Set<number>>(() => new Set());

  function alternarExpansao(unidadeId: number) {
    setExpandidas((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(unidadeId)) proximo.delete(unidadeId);
      else proximo.add(unidadeId);
      return proximo;
    });
  }

  const mostraContato = !visaoGeral && Boolean(onIniciarCanal);
  const colSpan =
    1 +
    (modo === "condominio" ? 6 : 7) +
    (mostraContato && modo === "atendente" ? 1 : 0) +
    1;

  return (
    <Table
      aria-label={modo === "condominio" ? "Fila do condomínio" : "Fila do negociador"}
      showExport={false}
      fitContainer
      containerClassName={embutida ? listGroupEmbeddedTableContainerClassName : undefined}
    >
      <ColgroupFilaDesktop modo={modo} visaoGeral={visaoGeral} mostraContato={mostraContato} />
      <TableHeader className={embutida ? listGroupEmbeddedTableHeaderClassName : undefined}>
        <TableRow className="border-border-subtle/50 hover:bg-transparent">
          <TableHead className="w-12" scope="col" aria-label="Expandir débitos" />
          {modo === "atendente" ? <TableHead>Condomínio</TableHead> : null}
          <TableHead>Unidade</TableHead>
          <TableHead>Inadimplência</TableHead>
          <TableHead>Situação</TableHead>
          {modo === "condominio" ? (
            visaoGeral ? <TableHead>RE responsável</TableHead> : <TableHead>Iniciar contato</TableHead>
          ) : null}
          {mostraContato && modo === "atendente" ? <TableHead>Iniciar contato</TableHead> : null}
          <TableHead>Último atendimento</TableHead>
          <TableHead>Próximo retorno</TableHead>
          <TableHead actions />
        </TableRow>
      </TableHeader>
      <TableBody>
        {itens.length === 0 ? (
          <TableEmpty colSpan={colSpan}>{emptyState}</TableEmpty>
        ) : (
          itens.map((item) => {
            const expandido = expandidas.has(item.unidadeId);
            const rowClass =
              destaqueUnidadeId === item.unidadeId
                ? "border-b border-border-subtle bg-gold-subtle/50 hover:bg-gold-subtle/50"
                : embutida
                  ? inadimplenciaDebitoRowClassName
                  : "border-b border-border-subtle bg-surface-card hover:bg-gold-subtle/15";
            return (
              <Fragment key={item.unidadeId}>
                <TableRow id={`fila-unidade-${item.unidadeId}`} className={rowClass}>
                  <TableCell className="w-12">
                    <div className="flex justify-start">
                      <BotaoExpandirDebitosFila
                        expandido={expandido}
                        rotuloUnidade={rotuloUnidade(item)}
                        onToggle={() => alternarExpansao(item.unidadeId)}
                      />
                    </div>
                  </TableCell>
                  {modo === "atendente" ? (
                    <TableCell className="text-on-surface">
                      {nomeCondominio(item.condominioId, cadastros)}
                    </TableCell>
                  ) : null}
                  <TableCell className="font-medium text-on-surface">{rotuloUnidade(item)}</TableCell>
                  <TableCell>
                    <CelulaInadimplenciaExpansivel item={item} alinhamento="start" />
                  </TableCell>
                  <TableCell className="align-middle whitespace-nowrap">
                    <div className="flex flex-col items-start gap-0.5">
                      <Badge variant={variantBadgeSituacaoFila(item.situacao)}>
                        {rotuloSituacaoFila(item.situacao)}
                      </Badge>
                      <FilaNegociacaoIndicador negociacao={item.negociacao} className="max-w-[14rem] truncate text-[11px]" />
                    </div>
                  </TableCell>
                  {modo === "condominio" ? (
                    visaoGeral ? (
                      <TableCell className="text-on-surface">
                        {item.codigoRe ?? <span className="text-on-surface-variant">Sem responsável</span>}
                      </TableCell>
                    ) : (
                      <TableCell>
                        <div className="flex justify-start">
                          <AtalhosContatoAtendente
                            compacto
                            unidadeId={item.unidadeId}
                            condominioId={item.condominioId}
                            identificacao={item.identificacao}
                            bloco={item.bloco}
                            onIniciar={(canal) => onIniciarCanal?.(item.unidadeId, canal)}
                          />
                        </div>
                      </TableCell>
                    )
                  ) : null}
                  {mostraContato && modo === "atendente" ? (
                    <TableCell>
                      <div className="flex justify-start">
                        <AtalhosContatoAtendente
                          compacto
                          unidadeId={item.unidadeId}
                          condominioId={item.condominioId}
                          identificacao={item.identificacao}
                          bloco={item.bloco}
                          onIniciar={(canal) => onIniciarCanal?.(item.unidadeId, canal)}
                        />
                      </div>
                    </TableCell>
                  ) : null}
                  <TableCell className="text-on-surface-variant tabular-nums">
                    {item.ultimoAtendimento
                      ? formatarDataHoraUltimoAtendimentoFila(item.ultimoAtendimento) || "—"
                      : "—"}
                  </TableCell>
                  <TableCell className="align-middle">
                    <div className="flex justify-start">
                      <CelulaProximoRetorno data={item.proximoRetorno} />
                    </div>
                  </TableCell>
                  <TableActionsCell
                    label={`Ações da cobrança ${rotuloUnidade(item)}`}
                    actions={acoesLinha(item)}
                  />
                </TableRow>
                {expandido ? (
                  <TableRow className="border-b border-border-subtle bg-surface-subtle/40 hover:bg-surface-subtle/40">
                    <TableCell colSpan={colSpan} className="p-sm">
                      <FilaInadimplenciaDebitosExpandido
                        cadastros={cadastros}
                        unidadeId={item.unidadeId}
                        totalRotulo={item.valorInadimplencia}
                        variante="desktop"
                        podeProposta={podeProposta}
                        onFechar={() => alternarExpansao(item.unidadeId)}
                        onVerDetalhes={() => onVerDetalhesUnidade?.(item)}
                        onFazerProposta={(debitoIds) => onPropostaComDebitos?.(item, debitoIds)}
                      />
                    </TableCell>
                  </TableRow>
                ) : null}
              </Fragment>
            );
          })
        )}
      </TableBody>
    </Table>
  );
}

function TabelaMobile({
  itens,
  modo,
  cadastros,
  emptyState,
  visaoGeral,
  selecionadas,
  onToggleUnidade,
  acoesLinha,
  onIniciarCanal,
  pageOffset = 0,
  totalItens = 0,
  onPropostaComDebitos,
  onVerDetalhesUnidade,
  podeProposta = false,
}: TabelaProps) {
  const [expandidas, setExpandidas] = useState<Set<number>>(() => new Set());

  function alternarExpansao(unidadeId: number) {
    setExpandidas((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(unidadeId)) proximo.delete(unidadeId);
      else proximo.add(unidadeId);
      return proximo;
    });
  }

  if (itens.length === 0) {
    return <TableMobileEmpty>{emptyState}</TableMobileEmpty>;
  }

  const mostraContato = !visaoGeral && Boolean(onIniciarCanal);

  return (
    <TableMobileList aria-label={modo === "condominio" ? "Fila do condomínio" : "Fila do negociador"}>
      {itens.map((item, index) => {
        const expandido = expandidas.has(item.unidadeId);
        const acoes = acoesLinha(item);
        const acoesRapidas = acoes.filter((acao) =>
          ["Histórico", "Registrar contato", "Proposta"].includes(acao.label),
        );
        const acoesExtras = acoes.filter(
          (acao) => !["Histórico", "Registrar contato", "Proposta"].includes(acao.label),
        );
        return (
          <TableMobileCard
            key={item.unidadeId}
            id={`fila-unidade-${item.unidadeId}`}
            className={
              mostraContato
                ? "border-brass/25 bg-gradient-to-b from-gold-subtle/70 to-surface-card"
                : undefined
            }
          >
            <TableMobileCardHeader>
              <span className="flex size-10 shrink-0 items-center justify-center">
                <BotaoExpandirDebitosFila
                  expandido={expandido}
                  rotuloUnidade={rotuloUnidade(item)}
                  onToggle={() => alternarExpansao(item.unidadeId)}
                />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-x-sm gap-y-xs">
                  <TableMobileTitle className="min-w-0 flex-1 text-body-md font-semibold leading-snug">
                    {tituloCobrancaMobile(item, modo, cadastros)}
                  </TableMobileTitle>
                  {totalItens > 0 ? (
                    <span className="shrink-0 rounded-full border border-border-subtle bg-surface-subtle px-2 py-0.5 text-body-sm tabular-nums text-on-surface-variant">
                      {index + 1 + pageOffset} de {totalItens}
                    </span>
                  ) : null}
                </div>
              </div>
              {acoesExtras.length > 0 ? (
                <TableActionsButton label={`Mais ações — ${rotuloUnidade(item)}`} actions={acoesExtras} />
              ) : (
                <span aria-hidden="true" />
              )}
            </TableMobileCardHeader>
            <div className="mt-sm flex flex-col gap-sm border-t border-border-subtle/30 pt-sm">
              <div className="flex items-start justify-between gap-md">
                <div className="min-w-0">
                  <p className="text-label-sm uppercase text-on-surface-variant">Inadimplência</p>
                  <CelulaInadimplenciaExpansivel item={item} alinhamento="start" />
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5">
                  <Badge variant={variantBadgeSituacaoFila(item.situacao)} className="shrink-0">
                    {rotuloSituacaoFila(item.situacao)}
                  </Badge>
                  <FilaNegociacaoIndicador
                    negociacao={item.negociacao}
                    className="max-w-[10rem] truncate text-end text-[11px]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-sm text-body-sm">
                {modo === "condominio" && visaoGeral ? (
                  <div className="min-w-0">
                    <p className="text-label-sm uppercase text-on-surface-variant">RE</p>
                    <p className="text-body-md text-on-surface">{item.codigoRe ?? "Sem responsável"}</p>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <p className="text-label-sm uppercase text-on-surface-variant">
                      {modo === "atendente" ? "Condomínio" : "Último"}
                    </p>
                    <p className="truncate text-body-md text-on-surface">
                      {modo === "atendente"
                        ? nomeCondominio(item.condominioId, cadastros)
                        : item.ultimoAtendimento
                          ? formatarDataHoraUltimoAtendimentoFila(item.ultimoAtendimento) || "—"
                          : "—"}
                    </p>
                  </div>
                )}
                <div className="min-w-0 text-end">
                  <p className="text-label-sm uppercase text-on-surface-variant">Retorno</p>
                  <div className="flex justify-end text-body-md">
                    <CelulaProximoRetorno data={item.proximoRetorno} />
                  </div>
                </div>
              </div>
            </div>
            {expandido ? (
              <FilaInadimplenciaDebitosExpandido
                cadastros={cadastros}
                unidadeId={item.unidadeId}
                totalRotulo={item.valorInadimplencia}
                variante="mobile"
                podeProposta={podeProposta}
                onFechar={() => alternarExpansao(item.unidadeId)}
                onVerDetalhes={() => onVerDetalhesUnidade?.(item)}
                onFazerProposta={(debitoIds) => onPropostaComDebitos?.(item, debitoIds)}
              />
            ) : null}
            {mostraContato ? (
              <div className="mt-sm">
                <AtalhosContatoAtendente
                  unidadeId={item.unidadeId}
                  condominioId={item.condominioId}
                  identificacao={item.identificacao}
                  bloco={item.bloco}
                  onIniciar={(canal) => onIniciarCanal?.(item.unidadeId, canal)}
                />
              </div>
            ) : null}
            {acoesRapidas.length > 0 ? (
              <div className="mt-sm flex flex-col gap-xs">
                {acoesRapidas.find((a) => a.label === "Registrar contato") ? (
                  <Button
                    type="button"
                    size="sm"
                    className="min-h-11 w-full"
                    variant={mostraContato ? "outline" : "primary"}
                    onClick={() => acoesRapidas.find((a) => a.label === "Registrar contato")?.onSelect()}
                  >
                    <Icon
                      icon={acoesRapidas.find((a) => a.label === "Registrar contato")!.icon}
                      size="sm"
                      aria-hidden
                    />
                    {mostraContato ? "Registrar sem abrir canal" : "Registrar contato"}
                  </Button>
                ) : null}
                <div className="grid grid-cols-2 gap-xs">
                  {acoesRapidas
                    .filter((acao) => acao.label !== "Registrar contato")
                    .map((acao) => (
                      <Button
                        key={acao.label}
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-10 w-full px-sm text-body-sm"
                        onClick={acao.onSelect}
                      >
                        <Icon icon={acao.icon} size="sm" className="shrink-0" aria-hidden />
                        {acao.label}
                      </Button>
                    ))}
                </div>
              </div>
            ) : null}
          </TableMobileCard>
        );
      })}
    </TableMobileList>
  );
}

function PainelGrupo({
  grupo,
  modo,
  cadastros,
  aberto,
  onToggle,
  variante,
  visaoGeral,
  selecionadas,
  destaqueUnidadeId,
  onToggleUnidade,
  acoesLinha,
  onIniciarCanal,
  onPropostaComDebitos,
  onVerDetalhesUnidade,
  podeProposta,
}: {
  grupo: GrupoFila;
  modo: "condominio" | "atendente";
  cadastros: Cadastros;
  aberto: boolean;
  onToggle: () => void;
  variante: "desktop" | "mobile";
  visaoGeral: boolean;
  selecionadas: Set<number>;
  destaqueUnidadeId: number | null;
  onToggleUnidade: (unidadeId: number, checked: boolean) => void;
  acoesLinha: (item: FilaCobrancaItem) => FilaLinhaAcao[];
  onIniciarCanal?: (unidadeId: number, canal: Extract<CanalAtalhoContato, "WhatsApp" | "E-mail">) => void;
  onPropostaComDebitos?: (item: FilaCobrancaItem, debitoIds: number[]) => void;
  onVerDetalhesUnidade?: (item: FilaCobrancaItem) => void;
  podeProposta?: boolean;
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
  }, [grupo.id, total]);

  const semResponsavel = grupo.itens.filter((item) => !item.codigoRe).length;
  const IconeGrupo = modo === "condominio" ? Building2 : User;

  const metaLinha = (
    <>
      {total} unidade{total === 1 ? "" : "s"}
      {modo === "condominio" && semResponsavel > 0 ? ` · ${semResponsavel} sem responsável` : ""}
    </>
  );

  return (
    <section className="min-w-0 w-full max-w-full overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card">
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
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-on-surface">{grupo.nome}</span>
                  <span className="mt-xs block text-body-sm font-normal text-on-surface-variant">{metaLinha}</span>
                </span>
              </span>
              <span
                className={`${listGroupAccordionChevronClassName} ${listGroupAccordionChevronDesktopClassName}`}
                aria-hidden
              >
                <Icon
                  icon={ChevronDown}
                  size="sm"
                  className={`transition-transform duration-200 ${aberto ? "rotate-180" : ""}`}
                />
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
              <span className="min-w-0">
                <span className="block truncate font-semibold text-on-surface">{grupo.nome}</span>
                <span className="mt-xs block text-body-sm font-normal text-on-surface-variant">{metaLinha}</span>
              </span>
            </span>
            <span className={listGroupAccordionChevronClassName} aria-hidden>
              <Icon
                icon={ChevronDown}
                size="sm"
                className={`transition-transform duration-200 ${aberto ? "rotate-180" : ""}`}
              />
            </span>
          </button>
        )}
      </h3>
      {aberto ? (
        <div
          id={painelId}
          role="region"
          aria-label={`Cobranças de ${grupo.nome}`}
          className={listGroupAccordionPanelClassName}
        >
          {variante === "desktop" ? (
            <div className={listGroupEmbeddedTableScrollClassName}>
              <TabelaDesktop
                itens={pageItens}
                modo={modo}
                cadastros={cadastros}
                emptyState={null}
                visaoGeral={visaoGeral}
                selecionadas={selecionadas}
                destaqueUnidadeId={destaqueUnidadeId}
                onToggleUnidade={onToggleUnidade}
                acoesLinha={acoesLinha}
                onIniciarCanal={onIniciarCanal}
                onPropostaComDebitos={onPropostaComDebitos}
                onVerDetalhesUnidade={onVerDetalhesUnidade}
                podeProposta={podeProposta}
                embutida
              />
            </div>
          ) : (
            <TabelaMobile
              itens={pageItens}
              modo={modo}
              cadastros={cadastros}
              emptyState={null}
              visaoGeral={visaoGeral}
              selecionadas={selecionadas}
              destaqueUnidadeId={destaqueUnidadeId}
              onToggleUnidade={onToggleUnidade}
              acoesLinha={acoesLinha}
              onIniciarCanal={onIniciarCanal}
              onPropostaComDebitos={onPropostaComDebitos}
              onVerDetalhesUnidade={onVerDetalhesUnidade}
              podeProposta={podeProposta}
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
  grupos: GrupoFila[];
  modo: "condominio" | "atendente";
  cadastros: Cadastros;
  emptyState: ReactNode;
  variante: "desktop" | "mobile";
  visaoGeral: boolean;
  selecionadas: Set<number>;
  destaqueUnidadeId: number | null;
  onToggleUnidade: (unidadeId: number, checked: boolean) => void;
  acoesLinha: (item: FilaCobrancaItem) => FilaLinhaAcao[];
  onIniciarCanal?: (unidadeId: number, canal: Extract<CanalAtalhoContato, "WhatsApp" | "E-mail">) => void;
  onPropostaComDebitos?: (item: FilaCobrancaItem, debitoIds: number[]) => void;
  onVerDetalhesUnidade?: (item: FilaCobrancaItem) => void;
  podeProposta?: boolean;
};

export function FilaPorGruposLista({
  grupos,
  modo,
  cadastros,
  emptyState,
  variante,
  visaoGeral,
  selecionadas,
  destaqueUnidadeId,
  onToggleUnidade,
  acoesLinha,
  onIniciarCanal,
  onPropostaComDebitos,
  onVerDetalhesUnidade,
  podeProposta = false,
}: ListaProps) {
  const pagina = usePaginaUmGrupo(grupos);
  const visiveis = pagina.visiveis;
  const listaRef = useRef<HTMLDivElement>(null);
  useDebitosIncrementais(
    modo === "condominio" ? grupos.map((item) => item.id) : [],
    modo === "condominio" ? visiveis[0]?.id : undefined,
  );
  const [abertos, setAbertos] = useState<Set<number>>(() => new Set());

  const grupoVisivelId = visiveis[0]?.id;
  useEffect(() => {
    setAbertos(abrirSomente(grupoVisivelId));
  }, [grupoVisivelId]);

  function irParaPaginaGrupo(novaPagina: number) {
    pagina.setPage(novaPagina);
    const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    listaRef.current?.scrollIntoView({
      behavior: reduzirMovimento ? "auto" : "smooth",
      block: "start",
    });
  }

  const rotuloGrupo =
    modo === "condominio"
      ? pagina.total === 1
        ? "condomínio"
        : "condomínios"
      : pagina.total === 1
        ? "negociador"
        : "negociadores";
  const rotuloAnterior =
    modo === "condominio" ? "Condomínio anterior" : "Negociador anterior";
  const rotuloProximo = modo === "condominio" ? "Próximo condomínio" : "Próximo negociador";

  if (grupos.length === 0) {
    return (
      <div className="min-w-0 w-full max-w-full overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card">
        {emptyState}
      </div>
    );
  }

  function alternar(id: number) {
    setAbertos((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(id)) proximo.delete(id);
      else proximo.add(id);
      return proximo;
    });
  }

  return (
    <div
      ref={listaRef}
      className="flex min-w-0 w-full max-w-full flex-col gap-lg"
      aria-label={modo === "condominio" ? "Fila por condomínio" : "Fila por negociador"}
    >
      {visiveis.map((grupo) => (
        <PainelGrupo
          key={grupo.id}
          grupo={grupo}
          modo={modo}
          cadastros={cadastros}
          aberto={abertos.has(grupo.id)}
          onToggle={() => alternar(grupo.id)}
          variante={variante}
          visaoGeral={visaoGeral}
          selecionadas={selecionadas}
          destaqueUnidadeId={destaqueUnidadeId}
          onToggleUnidade={onToggleUnidade}
          acoesLinha={acoesLinha}
          onIniciarCanal={onIniciarCanal}
          onPropostaComDebitos={onPropostaComDebitos}
          onVerDetalhesUnidade={onVerDetalhesUnidade}
          podeProposta={podeProposta}
        />
      ))}
      <Pagination
        page={pagina.page}
        total={pagina.total}
        pageCount={pagina.pageCount}
        onPageChange={irParaPaginaGrupo}
        itemLabel={rotuloGrupo}
        summaryMode="total"
        navigationMode="adjacent"
        previousLabel={rotuloAnterior}
        nextLabel={rotuloProximo}
      />
    </div>
  );
}
