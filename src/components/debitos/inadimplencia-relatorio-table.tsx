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
  vencimentoComposicaoDebito,
} from "@/lib/minutas/composicao-anexo-debitos";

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
  const texto = typeof valor === "number" ? moedaTotais(valor) : formatarMoeda(valor);
  return (
    <TableCell className={`tabular-nums whitespace-nowrap ${destaque ? "font-semibold" : ""}`}>
      {texto}
    </TableCell>
  );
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
};

const COL_SPAN = COLUNAS_ANEXO_COMPOSICAO_DEBITOS.length;

function rotuloCabecalhoComposicao(coluna: (typeof COLUNAS_ANEXO_COMPOSICAO_DEBITOS)[number]) {
  return coluna === "Total" ? (
    <TableHead key={coluna} className="font-bold">
      {coluna}
    </TableHead>
  ) : (
    <TableHead key={coluna}>{coluna}</TableHead>
  );
}

function rotuloLancamentoRelatorio(debito: Debito): string {
  const descricao = debito.descricao?.trim();
  if (descricao) return descricao;
  const referencia = debito.referencia?.trim();
  return referencia || "Lançamento";
}

function acoesMenuRelatorioUnidade(
  grupo: GrupoUnidadeInadimplencia,
  acoes: (item: Debito) => TableAction[],
): TableAction[] {
  if (grupo.debitos.length === 1) {
    return acoes(grupo.debitos[0]!);
  }
  const saida: TableAction[] = [];
  for (const debito of grupo.debitos) {
    saida.push({
      label: rotuloLancamentoRelatorio(debito),
      section: true,
      onSelect: () => undefined,
    });
    saida.push(...acoes(debito));
  }
  return saida;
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
}: Props) {
  let condominioAnterior: number | null = null;

  return (
    <Table
      aria-label="Inadimplência por condomínio"
      showExport={false}
      fitContainer={embutida}
      containerClassName={
        embutida
          ? rolagemInterna
            ? inadimplenciaRelatorioEmbeddedTableContainerClassName
            : inadimplenciaRelatorioEmbeddedTableContainerPaginadoClassName
          : undefined
      }
    >
      {embutida ? (
        <colgroup>
          <col className="w-[9%]" />
          <col className="w-[9%]" />
          <col className="w-[7%]" />
          <col className="w-[16%]" />
          <col className="w-[9%]" />
          <col className="w-[8%]" />
          <col className="w-[8%]" />
          <col className="w-[9%]" />
          <col className="w-[9%]" />
          <col className="w-[10%]" />
        </colgroup>
      ) : null}
      <TableHeader className={inadimplenciaRelatorioEmbeddedTableHeaderClassName}>
        <TableRow className="border-0 hover:bg-transparent">
          {COLUNAS_ANEXO_COMPOSICAO_DEBITOS.map((coluna) => rotuloCabecalhoComposicao(coluna))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {grupos.length === 0 ? (
          <TableEmpty colSpan={COL_SPAN}>{emptyState}</TableEmpty>
        ) : (
          grupos.flatMap((grupo, indiceGrupo) => {
            const linhas: ReactNode[] = [];
            const acoesUnidade = acoesMenuRelatorioUnidade(grupo, acoes);

            if (indiceGrupo > 0) {
              linhas.push(
                <TableRow
                  key={`espaco-unidade-${grupo.unidadeId}`}
                  className={inadimplenciaRelatorioUnitSpacerRowClassName}
                  aria-hidden
                >
                  <TableCell colSpan={COL_SPAN} />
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
                  <TableCell colSpan={COL_SPAN} className="py-sm">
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
                <TableCell colSpan={COL_SPAN} className="max-w-0 py-sm text-left">
                  <div className="flex min-w-0 items-center justify-between gap-sm">
                    <div className="flex min-w-0 items-center gap-sm">
                      <span className={inadimplenciaRelatorioUnitIconClassName} aria-hidden>
                        <Icon icon={DoorOpen} size="sm" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-body-md font-semibold text-on-surface">
                          Unidade {grupo.identificacao}
                        </span>
                        {grupo.responsavel !== "—" ? (
                          <span className="mt-xs block truncate text-body-sm font-normal text-on-surface-variant">
                            {grupo.responsavel}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    {acoesUnidade.length > 0 ? (
                      <TableActionsButton
                        className="shrink-0"
                        label={`Ações da unidade ${grupo.identificacao}`}
                        actions={acoesUnidade}
                      />
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>,
            );

            for (const item of grupo.debitos) {
              const partes = componentesComposicaoDebito(item);
              linhas.push(
                <TableRow key={item.id} className={inadimplenciaUnitDebitoRowClassName}>
                  <TableCell className="whitespace-nowrap">
                    {vencimentoComposicaoDebito(item)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {competenciaComposicaoDebito(item)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {codigoComposicaoDebito(item) || "—"}
                  </TableCell>
                  <TableCell className="max-w-0 text-left" title={item.descricao?.trim() || undefined}>
                    {item.descricao?.trim() || "—"}
                  </TableCell>
                  <CelulaMoeda valor={partes.valor} />
                  <CelulaMoeda valor={partes.juros} />
                  <CelulaMoeda valor={partes.multa} />
                  <CelulaMoeda valor={partes.atualiz} />
                  <CelulaMoeda valor={partes.honor} />
                  <CelulaMoeda valor={partes.total} destaque />
                </TableRow>,
              );
            }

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
              </TableRow>,
            );

            return linhas;
          })
        )}
      </TableBody>
      {grupos.length > 0 ? (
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
}: Props & { pageOffset?: number; totalGrupos?: number }) {
  if (grupos.length === 0) {
    return <TableMobileEmpty>{emptyState}</TableMobileEmpty>;
  }

  let condominioAnterior: number | null = null;

  return (
    <TableMobileList aria-label="Inadimplência por condomínio">
      {grupos.map((grupo, index) => {
        const mostrarCondo = destacarCondominios && grupo.condominioId !== condominioAnterior;
        if (mostrarCondo) condominioAnterior = grupo.condominioId;

        const acoesUnidade = acoesMenuRelatorioUnidade(grupo, acoes);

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
                {grupo.debitos.map((item) => {
                  const partes = componentesComposicaoDebito(item);
                  const codigo = codigoComposicaoDebito(item);
                  return (
                  <div key={item.id} className="flex flex-col gap-xs border-b border-border-subtle/30 pb-sm last:border-b-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-body-md font-medium text-on-surface">
                        {item.descricao?.trim() || "—"}
                      </p>
                      <p className="text-body-sm text-on-surface-variant">
                        Venc. {vencimentoComposicaoDebito(item)} · Comp. {competenciaComposicaoDebito(item)}
                        {codigo ? ` · Cód. ${codigo}` : ""}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-xs text-body-sm">
                      <span className="text-on-surface-variant">Valor</span>
                      <span className="tabular-nums">{formatarMoeda(String(partes.valor))}</span>
                      <span className="text-on-surface-variant">Juros</span>
                      <span className="tabular-nums">{formatarMoeda(String(partes.juros))}</span>
                      <span className="text-on-surface-variant">Multa</span>
                      <span className="tabular-nums">{formatarMoeda(String(partes.multa))}</span>
                      <span className="text-on-surface-variant">Atualiz.</span>
                      <span className="tabular-nums">{formatarMoeda(String(partes.atualiz))}</span>
                      <span className="text-on-surface-variant">Honor.</span>
                      <span className="tabular-nums">{formatarMoeda(String(partes.honor))}</span>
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
};

function PainelCondominio({
  condominio,
  aberto,
  onToggle,
  acoes,
  dataBase,
  variante,
  descricaoPrazoCondominio,
}: {
  condominio: GrupoCondominioInadimplencia;
  aberto: boolean;
  onToggle: () => void;
  acoes: (item: Debito) => TableAction[];
  dataBase: string;
  variante: "desktop" | "mobile";
  descricaoPrazoCondominio?: (condominioId: number) => string | undefined;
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
              totalGeral={condominio.totais}
              emptyState={null}
              acoes={acoes}
              dataBase={dataBase}
              destacarCondominios={false}
              embutida
              rolagemInterna={false}
            />
          ) : (
            <InadimplenciaRelatorioMobile
              grupos={unidadesPagina}
              totalGeral={condominio.totais}
              emptyState={null}
              acoes={acoes}
              dataBase={dataBase}
              destacarCondominios={false}
              pageOffset={offsetUnidadesPagina}
              totalGrupos={qtdUnidades}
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
}: ListaProps) {
  const [abertos, setAbertos] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    setAbertos(new Set(condominios.map((item) => item.condominioId)));
  }, [condominios]);

  if (condominios.length === 0) {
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
        />
      ))}
    </div>
  );
}
