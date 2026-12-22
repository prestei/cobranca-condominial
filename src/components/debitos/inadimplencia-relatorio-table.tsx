"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { BarChart3, Building2, ChevronDown, DoorOpen, MapPin, Sigma } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import {
  listGroupAccordionPanelFooterClassName,
  listGroupAccordionChevronClassName,
  inadimplenciaRelatorioEmbeddedTableContainerClassName,
  inadimplenciaRelatorioEmbeddedTableContainerPaginadoClassName,
  listGroupEmbeddedTableContainerClassName,
  inadimplenciaRelatorioUnitSpacerRowClassName,
  inadimplenciaRelatorioCondominioIconClassName,
  inadimplenciaRelatorioEmbeddedTableHeaderClassName,
  inadimplenciaRelatorioPanelBodyClassName,
  inadimplenciaRelatorioPanelHeaderToggleClassName,
  inadimplenciaRelatorioRodapeTotalRowClassName,
  inadimplenciaRelatorioUnitIconClassName,
  inadimplenciaUnitDebitoRowClassName,
  inadimplenciaUnitGroupRowClassName,
  inadimplenciaUnitSubtotalRowClassName,
} from "@/components/ui/list-group-accordion";
import { Pagination } from "@/components/ui/pagination";
import {
  Table,
  TableActionsButton,
  TableBody,
  TableCell,
  TableEmpty,
  TableFooter,
  TableHead,
  TableHeader,
  TableMobileCard,
  TableMobileCardHeader,
  TableMobileEmpty,
  TableMobileField,
  TableMobileList,
  TableMobileTitle,
  TableRow,
  type TableAction,
} from "@/components/ui/table";
import {
  formatarMoeda,
  nomeCondominio,
  nomeResponsavel,
  type Debito,
  type Cadastros,
} from "@/data/catalogo";
import {
  COLUNAS_ANEXO_COMPOSICAO_DEBITOS,
  codigoComposicaoDebito,
  competenciaComposicaoDebito,
  componentesComposicaoDebito,
  largurasPercentuaisColunasAnexo,
  vencimentoComposicaoDebito,
} from "@/lib/minutas/composicao-anexo-debitos";
import {
  CampoMoedaMobileEditavel,
  CelulaMoedaEditavelRelatorio,
  CelulaMoedaSomenteLeitura,
  CelulaTextoEditavelRelatorio,
  EdicaoInlineRelatorioProvider,
  useEdicaoInlineRelatorio,
  type EdicaoInlineRelatorioConfig,
} from "@/components/debitos/inadimplencia-relatorio-edicao-inline";
import {
  BotaoExcluirDebitoRelatorio,
  CelulaAcaoRelatorio,
  CelulaExcluirDebitoRelatorio,
  RelatorioColunaAcaoConteudo,
  type ExcluirDebitoRelatorioConfig,
} from "@/components/debitos/inadimplencia-relatorio-excluir-debito";

export type TotaisDebitoRelatorio = {
  valor: number;
  juros: number;
  multa: number;
  correcao: number;
  honorarios: number;
  total: number;
};

export type GrupoUnidadeInadimplencia = {
  condominioId: number;
  unidadeId: number;
  identificacao: string;
  responsavel: string;
  debitos: Debito[];
  totais: TotaisDebitoRelatorio;
};

function valorNumerico(valor: string) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

export function somarTotaisDebitos(itens: Debito[]): TotaisDebitoRelatorio {
  return itens.reduce<TotaisDebitoRelatorio>(
    (acc, item) => ({
      valor: acc.valor + valorNumerico(item.valorOriginal || item.valor),
      juros: acc.juros + valorNumerico(item.juros),
      multa: acc.multa + valorNumerico(item.multa),
      correcao: acc.correcao + valorNumerico(item.correcao),
      honorarios: acc.honorarios + valorNumerico(item.honorarios),
      total: acc.total + componentesComposicaoDebito(item).total,
    }),
    { valor: 0, juros: 0, multa: 0, correcao: 0, honorarios: 0, total: 0 },
  );
}

function responsavelDaUnidade(cadastros: Cadastros, unidadeId: number) {
  const vinculos = cadastros.vinculos.filter((item) => item.unidadeId === unidadeId);
  const principal = vinculos.find((item) => item.principal) ?? vinculos[0];
  return principal ? nomeResponsavel(principal.responsavelId, cadastros) : "—";
}

export function agruparDebitosPorUnidade(
  debitos: Debito[],
  cadastros: Cadastros,
): GrupoUnidadeInadimplencia[] {
  const mapa = new Map<number, GrupoUnidadeInadimplencia>();

  for (const item of debitos) {
    let grupo = mapa.get(item.unidadeId);
    if (!grupo) {
      const unidade = cadastros.unidades.find((u) => u.id === item.unidadeId);
      grupo = {
        condominioId: item.condominioId,
        unidadeId: item.unidadeId,
        identificacao: unidade?.identificacao?.trim() || String(item.unidadeId),
        responsavel: responsavelDaUnidade(cadastros, item.unidadeId),
        debitos: [],
        totais: { valor: 0, juros: 0, multa: 0, correcao: 0, honorarios: 0, total: 0 },
      };
      mapa.set(item.unidadeId, grupo);
    }
    grupo.debitos.push(item);
  }

  const grupos = [...mapa.values()].map((grupo) => {
    const debitos = [...grupo.debitos].sort((a, b) =>
      a.dataVencimento.localeCompare(b.dataVencimento),
    );
    return { ...grupo, debitos, totais: somarTotaisDebitos(debitos) };
  });

  return grupos.sort((a, b) => {
    const condo = nomeCondominio(a.condominioId, cadastros).localeCompare(nomeCondominio(b.condominioId, cadastros), "pt-BR");
    if (condo !== 0) return condo;
    return a.identificacao.localeCompare(b.identificacao, "pt-BR");
  });
}

export type GrupoCondominioInadimplencia = {
  condominioId: number;
  nome: string;
  unidades: GrupoUnidadeInadimplencia[];
  totais: TotaisDebitoRelatorio;
};

/** Alvo de lançamentos por página no painel expandido (cada unidade permanece inteira na mesma página). */
const TAMANHO_ALVO_LANCAMENTOS_PAGINA_RELATORIO = 100;

function paginarUnidadesRelatorioInadimplencia(
  unidades: GrupoUnidadeInadimplencia[],
  tamanhoAlvoLinhas: number,
): GrupoUnidadeInadimplencia[][] {
  if (unidades.length === 0) return [[]];

  const paginas: GrupoUnidadeInadimplencia[][] = [];
  let pagina: GrupoUnidadeInadimplencia[] = [];
  let linhasNaPagina = 0;

  for (const unidade of unidades) {
    const qtdLinhas = unidade.debitos.length;
    if (pagina.length > 0 && linhasNaPagina + qtdLinhas > tamanhoAlvoLinhas) {
      paginas.push(pagina);
      pagina = [];
      linhasNaPagina = 0;
    }
    pagina.push(unidade);
    linhasNaPagina += qtdLinhas;
  }
  if (pagina.length > 0) paginas.push(pagina);
  return paginas.length > 0 ? paginas : [[]];
}

/** Um bloco por condomínio, na ordem do nome — base da paginação (1 página = 1 condomínio). */
export function agruparDebitosPorCondominio(
  debitos: Debito[],
  cadastros: Cadastros,
): GrupoCondominioInadimplencia[] {
  const unidades = agruparDebitosPorUnidade(debitos, cadastros);
  const mapa = new Map<number, GrupoUnidadeInadimplencia[]>();

  for (const unidade of unidades) {
    const lista = mapa.get(unidade.condominioId) ?? [];
    lista.push(unidade);
    mapa.set(unidade.condominioId, lista);
  }

  return [...mapa.entries()]
    .map(([condominioId, unidadesDoCondo]) => ({
      condominioId,
      nome: nomeCondominio(condominioId, cadastros),
      unidades: unidadesDoCondo,
      totais: somarTotaisDebitos(unidadesDoCondo.flatMap((item) => item.debitos)),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

function moedaTotais(valor: number) {
  return formatarMoeda(String(valor));
}

function CelulaMoeda({
  valor,
  destaque = false,
}: {
  valor: number | string;
  destaque?: boolean;
}) {
  const numerico = typeof valor === "number" ? valor : Number(String(valor).replace(",", "."));
  return <CelulaMoedaSomenteLeitura valor={Number.isFinite(numerico) ? numerico : 0} destaque={destaque} />;
}

type Props = {
  grupos: GrupoUnidadeInadimplencia[];
  totalGeral: TotaisDebitoRelatorio;
  emptyState: ReactNode;
  acoes: (item: Debito) => TableAction[];
  /** Data-base do painel (ISO); mantida no contrato do componente para filtros externos. */
  dataBase: string;
  destacarCondominios?: boolean;
  /** Remove borda/sombra do wrapper quando a tabela fica dentro do painel do condomínio. */
  embutida?: boolean;
  /** `false` quando o painel usa paginação — evita scroll interno que esconde o total da unidade. */
  rolagemInterna?: boolean;
  /** Rótulo da linha de totais no rodapé (ex.: visão Geral em todos os condomínios). */
  rotuloRodapeTotal?: string;
  excluirDebito?: ExcluirDebitoRelatorioConfig;
};

const COL_SPAN = COLUNAS_ANEXO_COMPOSICAO_DEBITOS.length;

function colSpanTabela(comColunaExcluir: boolean) {
  return COL_SPAN + (comColunaExcluir ? 1 : 0);
}

function CelulaAcoesDebitoVazia() {
  return <CelulaAcaoRelatorio ariaHidden />;
}

function acoesMenuRelatorioUnidade(
  grupo: GrupoUnidadeInadimplencia,
  acoes: (item: Debito) => TableAction[],
): TableAction[] {
  const porDebito = grupo.debitos.map((debito) => acoes(debito));
  const daUnidade: TableAction[] = [];
  const vistas = new Set<string>();
  for (const lista of porDebito) {
    for (const acao of lista) {
      if (acao.escopo !== "unidade" || vistas.has(acao.label)) continue;
      vistas.add(acao.label);
      daUnidade.push(acao);
    }
  }
  return daUnidade;
}

export function InadimplenciaRelatorioDesktop({
  grupos,
  totalGeral,
  emptyState,
  acoes,
  dataBase: _dataBase,
  destacarCondominios = false,
  embutida = false,
  rolagemInterna = true,
  rotuloRodapeTotal = "Total do condomínio",
  excluirDebito,
}: Props) {
  const comColunaExcluir = Boolean(excluirDebito);
  const colunasTabela = colSpanTabela(comColunaExcluir);
  const edicao = useEdicaoInlineRelatorio();
  const gruposExibicao = useMemo(
    () =>
      grupos.map((grupo) => {
        const debitos = grupo.debitos.map((item) => edicao.ajustarDebito(item));
        return { ...grupo, debitos, totais: somarTotaisDebitos(debitos) };
      }),
    [grupos, edicao],
  );
  let condominioAnterior: number | null = null;
  const largurasColunas = largurasPercentuaisColunasAnexo();

  return (
    <Table
      aria-label="Inadimplência por condomínio"
      showExport={false}
      fitContainer
      containerClassName={
        embutida
          ? rolagemInterna
            ? inadimplenciaRelatorioEmbeddedTableContainerClassName
            : inadimplenciaRelatorioEmbeddedTableContainerPaginadoClassName
          : undefined
      }
    >
      <colgroup>
        {largurasColunas.map((largura, indice) => (
          <col key={COLUNAS_ANEXO_COMPOSICAO_DEBITOS[indice]} style={{ width: largura }} />
        ))}
        {comColunaExcluir ? <col className="w-10" /> : null}
      </colgroup>
      <TableHeader className={inadimplenciaRelatorioEmbeddedTableHeaderClassName}>
        <TableRow className="border-0 hover:bg-transparent [&_th]:border-x-0">
          {COLUNAS_ANEXO_COMPOSICAO_DEBITOS.map((coluna, indice) => (
            <TableHead
              key={coluna}
              align={indice >= 4 ? "right" : "left"}
              className={coluna === "Total" ? "font-bold" : undefined}
            >
              {coluna}
            </TableHead>
          ))}
          {comColunaExcluir ? (
            <TableHead align="right" className="w-10 !p-0 align-middle">
              <RelatorioColunaAcaoConteudo>
                <span className="sr-only">Excluir</span>
              </RelatorioColunaAcaoConteudo>
            </TableHead>
          ) : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {gruposExibicao.length === 0 ? (
          <TableEmpty colSpan={colunasTabela}>{emptyState}</TableEmpty>
        ) : (
          gruposExibicao.flatMap((grupo, indiceGrupo) => {
            const grupoOriginal = grupos[indiceGrupo] ?? grupo;
            const linhas: ReactNode[] = [];
            const acoesUnidade = acoesMenuRelatorioUnidade(grupoOriginal, acoes);

            if (indiceGrupo > 0) {
              linhas.push(
                <TableRow
                  key={`espaco-unidade-${grupo.unidadeId}`}
                  className={inadimplenciaRelatorioUnitSpacerRowClassName}
                  aria-hidden
                >
                  <TableCell colSpan={colunasTabela} />
                </TableRow>,
              );
            }

            if (destacarCondominios && grupo.condominioId !== condominioAnterior) {
              condominioAnterior = grupo.condominioId;
              linhas.push(
                <TableRow
                  key={`condo-${grupo.condominioId}`}
                  className="border-t-2 border-border-strong bg-surface-subtle hover:bg-surface-subtle"
                >
                  <TableCell colSpan={colunasTabela} className="py-sm">
                    <div className="flex items-center gap-sm text-label-lg font-semibold text-on-surface">
                      <Icon icon={Building2} size="sm" className="text-on-surface-variant" />
                      {nomeCondominio(grupo.condominioId)}
                    </div>
                  </TableCell>
                </TableRow>,
              );
            }

            linhas.push(
              <TableRow
                key={`unidade-${grupo.unidadeId}`}
                className={inadimplenciaUnitGroupRowClassName}
              >
                <TableCell
                  colSpan={comColunaExcluir ? COL_SPAN : colunasTabela}
                  className="max-w-0 py-sm text-left"
                >
                  <div
                    className={[
                      "flex min-w-0 items-center gap-sm",
                      !comColunaExcluir && acoesUnidade.length > 0 ? "justify-between" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span className={inadimplenciaRelatorioUnitIconClassName} aria-hidden>
                      <Icon icon={DoorOpen} size="sm" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block text-body-md font-semibold text-on-surface">
                        Unidade {grupo.identificacao}
                      </span>
                      {grupo.responsavel !== "—" ? (
                        <span className="mt-xs block truncate text-body-sm font-normal text-on-surface-variant">
                          {grupo.responsavel}
                        </span>
                      ) : null}
                    </div>
                    {!comColunaExcluir && acoesUnidade.length > 0 ? (
                      <TableActionsButton
                        className="shrink-0"
                        label={`Ações da unidade ${grupo.identificacao}`}
                        actions={acoesUnidade}
                      />
                    ) : null}
                  </div>
                </TableCell>
                {comColunaExcluir ? (
                  acoesUnidade.length > 0 ? (
                    <CelulaAcaoRelatorio>
                      <TableActionsButton
                        label={`Ações da unidade ${grupo.identificacao}`}
                        actions={acoesUnidade}
                      />
                    </CelulaAcaoRelatorio>
                  ) : (
                    <CelulaAcoesDebitoVazia />
                  )
                ) : null}
              </TableRow>,
            );

            grupo.debitos.forEach((item, indiceDebito) => {
              const itemOriginal = grupoOriginal.debitos[indiceDebito] ?? item;
              const partes = componentesComposicaoDebito(item);
              linhas.push(
                <TableRow key={item.id} className={inadimplenciaUnitDebitoRowClassName}>
                  <CelulaTextoEditavelRelatorio
                    debito={itemOriginal}
                    parte="vencimento"
                    textoExibido={vencimentoComposicaoDebito(item)}
                    rotulo="Vencimento"
                    alinhamento="left"
                  />
                  <CelulaTextoEditavelRelatorio
                    debito={itemOriginal}
                    parte="competencia"
                    textoExibido={competenciaComposicaoDebito(item)}
                    rotulo="Competência"
                    alinhamento="left"
                  />
                  <CelulaTextoEditavelRelatorio
                    debito={itemOriginal}
                    parte="codigo"
                    textoExibido={codigoComposicaoDebito(item) || "—"}
                    rotulo="Código"
                    alinhamento="left"
                    className="whitespace-nowrap tabular-nums"
                  />
                  <CelulaTextoEditavelRelatorio
                    debito={itemOriginal}
                    parte="descricao"
                    textoExibido={item.descricao?.trim() || "—"}
                    rotulo="Descrição"
                    alinhamento="left"
                    className="max-w-0 text-left"
                  />
                  <CelulaMoedaEditavelRelatorio
                    debito={itemOriginal}
                    parte="valor"
                    valorNumerico={partes.valor}
                    rotulo="Valor"
                  />
                  <CelulaMoedaEditavelRelatorio
                    debito={itemOriginal}
                    parte="juros"
                    valorNumerico={partes.juros}
                    rotulo="Juros"
                  />
                  <CelulaMoedaEditavelRelatorio
                    debito={itemOriginal}
                    parte="multa"
                    valorNumerico={partes.multa}
                    rotulo="Multa"
                  />
                  <CelulaMoedaEditavelRelatorio
                    debito={itemOriginal}
                    parte="atualiz"
                    valorNumerico={partes.atualiz}
                    rotulo="Atualização monetária"
                  />
                  <CelulaMoedaEditavelRelatorio
                    debito={itemOriginal}
                    parte="honor"
                    valorNumerico={partes.honor}
                    rotulo="Honorários"
                  />
                  <CelulaMoedaSomenteLeitura valor={partes.total} destaque />
                  {comColunaExcluir && excluirDebito ? (
                    <CelulaExcluirDebitoRelatorio debito={itemOriginal} onExcluir={excluirDebito.onExcluir} />
                  ) : null}
                </TableRow>,
              );
            });

            linhas.push(
              <TableRow
                key={`total-unidade-${grupo.unidadeId}`}
                className={inadimplenciaUnitSubtotalRowClassName}
              >
                <TableCell
                  colSpan={4}
                  className="whitespace-nowrap text-left text-body-sm font-semibold text-on-surface-variant"
                >
                  Total da unidade
                </TableCell>
                <CelulaMoeda valor={grupo.totais.valor} destaque />
                <CelulaMoeda valor={grupo.totais.juros} destaque />
                <CelulaMoeda valor={grupo.totais.multa} destaque />
                <CelulaMoeda valor={grupo.totais.correcao} destaque />
                <CelulaMoeda valor={grupo.totais.honorarios} destaque />
                <CelulaMoeda valor={grupo.totais.total} destaque />
                {comColunaExcluir ? <CelulaAcoesDebitoVazia /> : null}
              </TableRow>,
            );

            return linhas;
          })
        )}
      </TableBody>
      {gruposExibicao.length > 0 ? (
        <TableFooter className="border-t-0 bg-transparent">
          <TableRow className={inadimplenciaRelatorioRodapeTotalRowClassName}>
            <TableCell colSpan={4} className="py-md">
              <div className="flex min-w-0 items-center gap-sm">
                <span className={inadimplenciaRelatorioCondominioIconClassName} aria-hidden>
                  <Icon icon={Sigma} size="sm" />
                </span>
                <span className="font-semibold text-on-surface">{rotuloRodapeTotal}</span>
              </div>
            </TableCell>
            <CelulaMoeda valor={totalGeral.valor} destaque />
            <CelulaMoeda valor={totalGeral.juros} destaque />
            <CelulaMoeda valor={totalGeral.multa} destaque />
            <CelulaMoeda valor={totalGeral.correcao} destaque />
            <CelulaMoeda valor={totalGeral.honorarios} destaque />
            <CelulaMoeda valor={totalGeral.total} destaque />
            {comColunaExcluir ? <CelulaAcoesDebitoVazia /> : null}
          </TableRow>
        </TableFooter>
      ) : null}
    </Table>
  );
}

export function InadimplenciaRelatorioMobile({
  grupos,
  totalGeral,
  emptyState,
  acoes,
  dataBase: _dataBase,
  destacarCondominios = false,
  rotuloRodapeTotal = "Total do condomínio",
  pageOffset = 0,
  totalGrupos = 0,
  excluirDebito,
}: Props & { pageOffset?: number; totalGrupos?: number }) {
  const edicao = useEdicaoInlineRelatorio();
  const gruposExibicao = useMemo(
    () =>
      grupos.map((grupo) => {
        const debitos = grupo.debitos.map((item) => edicao.ajustarDebito(item));
        return { ...grupo, debitos, totais: somarTotaisDebitos(debitos) };
      }),
    [grupos, edicao],
  );
  if (gruposExibicao.length === 0) {
    return <TableMobileEmpty>{emptyState}</TableMobileEmpty>;
  }

  let condominioAnterior: number | null = null;

  return (
    <TableMobileList aria-label="Inadimplência por condomínio">
      {gruposExibicao.map((grupo, index) => {
        const grupoOriginal = grupos[index] ?? grupo;
        const mostrarCondo = destacarCondominios && grupo.condominioId !== condominioAnterior;
        if (mostrarCondo) condominioAnterior = grupo.condominioId;

        const acoesUnidade = acoesMenuRelatorioUnidade(grupoOriginal, acoes);

        return (
          <div key={grupo.unidadeId} className="mt-lg flex flex-col gap-sm first:mt-0">
            {mostrarCondo ? (
              <p className="flex items-center gap-sm px-xs text-label-lg font-semibold text-on-surface">
                <Icon icon={Building2} size="sm" className="text-on-surface-variant" />
                {nomeCondominio(grupo.condominioId)}
              </p>
            ) : null}
            <TableMobileCard>
              <TableMobileCardHeader className="-mx-md mb-sm bg-gold-subtle/55 px-md py-sm">
                <span className={inadimplenciaRelatorioUnitIconClassName} aria-hidden="true">
                  <Icon icon={DoorOpen} size="sm" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-x-sm gap-y-xs">
                    <TableMobileTitle className="min-w-0 flex-1 text-body-md font-semibold leading-snug">
                      Unidade {grupo.identificacao}
                    </TableMobileTitle>
                    <div className="flex shrink-0 items-center gap-xs">
                      {totalGrupos > 0 ? (
                        <span className="rounded-full border border-border-subtle bg-surface-subtle px-2 py-0.5 text-body-sm tabular-nums text-on-surface-variant">
                          {index + 1 + pageOffset} de {totalGrupos}
                        </span>
                      ) : null}
                      {acoesUnidade.length > 0 ? (
                        <TableActionsButton
                          label={`Ações da unidade ${grupo.identificacao}`}
                          actions={acoesUnidade}
                        />
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-xs truncate text-body-sm text-on-surface-variant">{grupo.responsavel}</p>
                </div>
              </TableMobileCardHeader>
              <div className="mt-sm flex flex-col gap-sm border-t border-border-subtle/30 pt-sm">
                {grupo.debitos.map((item, indiceDebito) => {
                  const itemOriginal = grupoOriginal.debitos[indiceDebito] ?? item;
                  const partes = componentesComposicaoDebito(item);
                  const codigo = codigoComposicaoDebito(item);
                  return (
                  <div key={item.id} className="flex flex-col gap-xs border-b border-border-subtle/30 pb-sm last:border-b-0 last:pb-0">
                    <div className="flex min-w-0 items-start justify-between gap-sm">
                      <div className="min-w-0">
                        <p className="text-body-md font-medium text-on-surface">
                          {item.descricao?.trim() || "—"}
                        </p>
                        <p className="text-body-sm text-on-surface-variant">
                          Venc. {vencimentoComposicaoDebito(item)} · Comp. {competenciaComposicaoDebito(item)}
                          {codigo ? ` · Cód. ${codigo}` : ""}
                        </p>
                      </div>
                      {excluirDebito ? (
                        <BotaoExcluirDebitoRelatorio
                          debito={itemOriginal}
                          onExcluir={excluirDebito.onExcluir}
                        />
                      ) : null}
                    </div>
                    <div className="grid grid-cols-2 gap-xs text-body-sm">
                      <CampoMoedaMobileEditavel
                        rotulo="Valor"
                        debito={itemOriginal}
                        parte="valor"
                        valorNumerico={partes.valor}
                      />
                      <CampoMoedaMobileEditavel
                        rotulo="Juros"
                        debito={itemOriginal}
                        parte="juros"
                        valorNumerico={partes.juros}
                      />
                      <CampoMoedaMobileEditavel
                        rotulo="Multa"
                        debito={itemOriginal}
                        parte="multa"
                        valorNumerico={partes.multa}
                      />
                      <CampoMoedaMobileEditavel
                        rotulo="Atualiz."
                        debito={itemOriginal}
                        parte="atualiz"
                        valorNumerico={partes.atualiz}
                      />
                      <CampoMoedaMobileEditavel
                        rotulo="Honor."
                        debito={itemOriginal}
                        parte="honor"
                        valorNumerico={partes.honor}
                      />
                      <span className="font-medium text-on-surface">Total</span>
                      <span className="font-semibold tabular-nums">{formatarMoeda(String(partes.total))}</span>
                    </div>
                  </div>
                  );
                })}
                <div className="-mx-md rounded-b-lg bg-surface-container-low px-md py-sm">
                  <TableMobileField label="Total da unidade" stacked>
                    <span className="font-semibold tabular-nums">{moedaTotais(grupo.totais.total)}</span>
                    <span className="block text-body-sm text-on-surface-variant">
                      Valor {moedaTotais(grupo.totais.valor)} · Juros {moedaTotais(grupo.totais.juros)} · Multa{" "}
                      {moedaTotais(grupo.totais.multa)} · Atualiz. {moedaTotais(grupo.totais.correcao)} · Honor.{" "}
                      {moedaTotais(grupo.totais.honorarios)}
                    </span>
                  </TableMobileField>
                </div>
              </div>
            </TableMobileCard>
          </div>
        );
      })}
      <div className="rounded-lg border border-border-subtle bg-gold-subtle px-md py-sm">
        <p className="flex items-center gap-sm text-label-lg font-semibold text-on-surface">
          <span className={inadimplenciaRelatorioCondominioIconClassName} aria-hidden>
            <Icon icon={Sigma} size="sm" />
          </span>
          {rotuloRodapeTotal}
        </p>
        <p className="mt-xs text-body-md font-semibold tabular-nums text-on-surface">
          {moedaTotais(totalGeral.total)}
        </p>
        <p className="mt-xs text-body-sm text-on-surface-variant">
          Valor {moedaTotais(totalGeral.valor)} · Juros {moedaTotais(totalGeral.juros)} · Multa{" "}
          {moedaTotais(totalGeral.multa)} · Atualiz. {moedaTotais(totalGeral.correcao)} · Honor.{" "}
          {moedaTotais(totalGeral.honorarios)}
        </p>
      </div>
    </TableMobileList>
  );
}

type ListaProps = {
  condominios: GrupoCondominioInadimplencia[];
  emptyState: ReactNode;
  acoes: (item: Debito) => TableAction[];
  dataBase: string;
  /** `desktop` usa tabela; `mobile` usa cards. */
  variante: "desktop" | "mobile";
  descricaoPrazoCondominio?: (condominioId: number) => string | undefined;
  edicaoInline?: EdicaoInlineRelatorioConfig;
  excluirDebito?: ExcluirDebitoRelatorioConfig;
};

function PainelCondominio({
  condominio,
  aberto,
  onToggle,
  acoes,
  dataBase,
  variante,
  descricaoPrazoCondominio,
  excluirDebito,
}: {
  condominio: GrupoCondominioInadimplencia;
  aberto: boolean;
  onToggle: () => void;
  acoes: (item: Debito) => TableAction[];
  dataBase: string;
  variante: "desktop" | "mobile";
  descricaoPrazoCondominio?: (condominioId: number) => string | undefined;
  excluirDebito?: ExcluirDebitoRelatorioConfig;
}) {
  const painelId = useId();
  const [page, setPage] = useState(1);
  const qtdUnidades = condominio.unidades.length;

  const paginasUnidades = useMemo(
    () =>
      paginarUnidadesRelatorioInadimplencia(
        condominio.unidades,
        TAMANHO_ALVO_LANCAMENTOS_PAGINA_RELATORIO,
      ),
    [condominio.unidades],
  );
  const pageCount = Math.max(1, paginasUnidades.length);
  const currentPage = Math.min(page, pageCount);
  const unidadesPagina = paginasUnidades[currentPage - 1] ?? [];
  const offsetUnidadesPagina = useMemo(() => {
    let offset = 0;
    for (let indice = 0; indice < currentPage - 1; indice += 1) {
      offset += paginasUnidades[indice]?.length ?? 0;
    }
    return offset;
  }, [paginasUnidades, currentPage]);

  useEffect(() => {
    setPage(1);
  }, [condominio.condominioId, qtdUnidades]);

  const edicao = useEdicaoInlineRelatorio();
  const totaisRodapeCondominio = useMemo(
    () =>
      somarTotaisDebitos(
        condominio.unidades.flatMap((grupo) => grupo.debitos.map((debito) => edicao.ajustarDebito(debito))),
      ),
    [condominio.unidades, edicao],
  );

  const linhaPrazo = descricaoPrazoCondominio?.(condominio.condominioId);
  const rotuloTotalUnidades =
    qtdUnidades === 1 ? "1 unidade" : `${qtdUnidades} unidades`;

  return (
    <section className="overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card">
      <h3 className="text-label-lg text-on-surface">
        <button
          type="button"
          className={inadimplenciaRelatorioPanelHeaderToggleClassName}
          aria-expanded={aberto}
          aria-controls={painelId}
          onClick={onToggle}
        >
          <span className="flex min-w-0 flex-1 items-center gap-sm">
            <span className={inadimplenciaRelatorioCondominioIconClassName} aria-hidden>
              <Icon icon={BarChart3} size="sm" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-body-lg font-semibold text-primary">{condominio.nome}</span>
              <span className="mt-xs flex flex-wrap items-center gap-x-xs gap-y-0 text-body-sm font-normal text-on-surface-variant">
                <span className="inline-flex items-center gap-xs">
                  <Icon icon={MapPin} size="sm" className="shrink-0" aria-hidden />
                  Unidades e lançamentos por período
                </span>
                {linhaPrazo ? <span>· {linhaPrazo}</span> : null}
              </span>
            </span>
          </span>
          <span className="hidden shrink-0 items-center gap-xs rounded-md border border-border-subtle bg-surface-card px-sm py-xs text-body-sm tabular-nums text-on-surface-variant min-[768px]:inline-flex">
            <Icon icon={DoorOpen} size="sm" className="shrink-0" aria-hidden />
            {rotuloTotalUnidades}
          </span>
          <span
            className={`${listGroupAccordionChevronClassName} shrink-0 min-[768px]:justify-self-end`}
            aria-hidden
          >
            <Icon
              icon={ChevronDown}
              size="sm"
              className={`transition-transform duration-200 ${aberto ? "rotate-180" : ""}`}
            />
          </span>
        </button>
      </h3>
      {aberto ? (
        <div
          id={painelId}
          role="region"
          aria-label={`Débitos de ${condominio.nome}`}
          className={inadimplenciaRelatorioPanelBodyClassName}
        >
          {variante === "desktop" ? (
            <InadimplenciaRelatorioDesktop
              grupos={unidadesPagina}
              totalGeral={totaisRodapeCondominio}
              emptyState={null}
              acoes={acoes}
              dataBase={dataBase}
              destacarCondominios={false}
              embutida
              rolagemInterna={false}
              excluirDebito={excluirDebito}
            />
          ) : (
            <InadimplenciaRelatorioMobile
              grupos={unidadesPagina}
              totalGeral={totaisRodapeCondominio}
              emptyState={null}
              acoes={acoes}
              dataBase={dataBase}
              destacarCondominios={false}
              pageOffset={offsetUnidadesPagina}
              totalGrupos={qtdUnidades}
              excluirDebito={excluirDebito}
            />
          )}
          {qtdUnidades > 0 ? (
            <div className={`${listGroupAccordionPanelFooterClassName} pt-md`}>
              <Pagination
                page={currentPage}
                total={qtdUnidades}
                pageCount={pageCount}
                range={
                  unidadesPagina.length > 0
                    ? {
                        from: offsetUnidadesPagina + 1,
                        to: offsetUnidadesPagina + unidadesPagina.length,
                      }
                    : { from: 0, to: 0 }
                }
                onPageChange={setPage}
                itemLabel={qtdUnidades === 1 ? "unidade encontrada" : "unidades encontradas"}
                summaryMode="total"
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** Lista todos os condomínios com espaço entre blocos e painel recolhível por condomínio. */
export function InadimplenciaPorCondominioLista({
  condominios,
  emptyState,
  acoes,
  dataBase,
  variante,
  descricaoPrazoCondominio,
  edicaoInline,
  excluirDebito,
}: ListaProps) {
  const [abertos, setAbertos] = useState<Set<number>>(() => new Set());

  const grupoVisivelId = condominios[0]?.condominioId;
  useEffect(() => {
    setAbertos((atual) => {
      if (grupoVisivelId == null) return atual.size === 0 ? atual : new Set();
      if (atual.size === 1 && atual.has(grupoVisivelId)) return atual;
      return new Set([grupoVisivelId]);
    });
  }, [grupoVisivelId]);

  if (condominios.length === 0) {
    return (
      <EdicaoInlineRelatorioProvider config={edicaoInline}>
        <div className="overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card">
          {emptyState}
        </div>
      </EdicaoInlineRelatorioProvider>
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
    <EdicaoInlineRelatorioProvider config={edicaoInline}>
      <div className="flex flex-col gap-lg" aria-label="Inadimplência por condomínio">
        {condominios.map((condominio) => (
          <PainelCondominio
            key={condominio.condominioId}
            condominio={condominio}
            aberto={abertos.has(condominio.condominioId)}
            onToggle={() => alternar(condominio.condominioId)}
            acoes={acoes}
            dataBase={dataBase}
            variante={variante}
            descricaoPrazoCondominio={descricaoPrazoCondominio}
            excluirDebito={excluirDebito}
          />
        ))}
      </div>
    </EdicaoInlineRelatorioProvider>
  );
}
