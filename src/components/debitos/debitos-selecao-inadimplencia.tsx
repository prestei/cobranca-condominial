"use client";

import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/input";
import {
  inadimplenciaDebitoRowClassName,
  listGroupEmbeddedTableHeaderClassName,
} from "@/components/ui/list-group-accordion";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  CelulaMoedaEditavelRelatorio,
  CelulaMoedaSomenteLeitura,
  CelulaTextoEditavelRelatorio,
  EdicaoInlineRelatorioProvider,
  useEdicaoInlineRelatorio,
  type EdicaoInlineRelatorioConfig,
} from "@/components/debitos/inadimplencia-relatorio-edicao-inline";
import {
  competenciaComposicaoDebito,
  componentesComposicaoDebito,
  vencimentoComposicaoDebito,
} from "@/lib/minutas/composicao-anexo-debitos";
import {
  debitoEmAberto,
  formatarData,
  formatarMoeda,
  persistedDebtBalance,
  type Debito,
} from "@/data/catalogo";

function valorNumerico(valor: string) {
  const n = Number.parseFloat(valor);
  return Number.isFinite(n) ? n : 0;
}

function jurosMultaTotal(debito: Debito) {
  return valorNumerico(debito.juros) + valorNumerico(debito.multa);
}

function saldoAtualizadoExibicao(debito: Debito) {
  const saldo = persistedDebtBalance(debito);
  return saldo ? formatarMoeda(saldo) : "—";
}

function badgeVariantSituacao(situacao: string): "error" | "secondary" | "neutral" {
  const norm = situacao.trim().toLowerCase();
  if (norm === "em aberto") return "error";
  if (norm === "em negociação") return "secondary";
  return "neutral";
}

export type DebitosSelecaoInadimplenciaProps = {
  debitos: Debito[];
  selecionados: Set<number> | number[];
  onAlternarDebito: (id: number, checked: boolean) => void;
  onAlternarTodos?: (checked: boolean) => void;
  /** Quando omitido, só débitos em aberto podem ser marcados. */
  podeMarcarDebito?: (debito: Debito) => boolean;
  edicaoInline?: EdicaoInlineRelatorioConfig;
  ariaLabel?: string;
  /** `tabela` só desktop; `lista` só cartões; `responsivo` alterna por breakpoint. */
  layout?: "tabela" | "lista" | "responsivo";
};

function idsSelecionados(selecionados: Set<number> | number[]) {
  return selecionados instanceof Set ? selecionados : new Set(selecionados);
}

export function DebitosSelecaoInadimplencia(props: DebitosSelecaoInadimplenciaProps) {
  return (
    <EdicaoInlineRelatorioProvider config={props.edicaoInline}>
      <DebitosSelecaoInadimplenciaConteudo {...props} />
    </EdicaoInlineRelatorioProvider>
  );
}

function DebitosSelecaoInadimplenciaConteudo({
  debitos,
  selecionados,
  onAlternarDebito,
  onAlternarTodos,
  podeMarcarDebito = debitoEmAberto,
  ariaLabel = "Débitos vinculados",
  layout = "responsivo",
}: DebitosSelecaoInadimplenciaProps) {
  const edicao = useEdicaoInlineRelatorio();
  const marcados = idsSelecionados(selecionados);
  const idsMarcaveis = debitos.filter(podeMarcarDebito).map((d) => d.id);
  const todosMarcados = idsMarcaveis.length > 0 && idsMarcaveis.every((id) => marcados.has(id));

  const debitosExibicao = useMemo(
    () => debitos.map((item) => edicao.ajustarDebito(item)),
    [debitos, edicao],
  );

  const comEdicao = edicao.habilitada;

  const tabela = (
    <Table
      aria-label={ariaLabel}
      showExport={false}
      fitContainer={!comEdicao}
      containerClassName="rounded-lg border border-border-subtle"
    >
      <TableHeader className={listGroupEmbeddedTableHeaderClassName}>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-10 shrink-0">
            {onAlternarTodos ? (
              <Checkbox
                aria-label="Selecionar todos os débitos"
                checked={todosMarcados}
                disabled={idsMarcaveis.length === 0}
                onChange={(event) => onAlternarTodos(event.target.checked)}
              />
            ) : null}
          </TableHead>
          <TableHead className={comEdicao ? "whitespace-nowrap" : undefined}>Descrição</TableHead>
          <TableHead className={comEdicao ? "whitespace-nowrap" : undefined}>Competência</TableHead>
          <TableHead className={comEdicao ? "whitespace-nowrap" : undefined}>Vencimento</TableHead>
          <TableHead align="right" className={comEdicao ? "whitespace-nowrap" : undefined}>
            Valor original
          </TableHead>
          {comEdicao ? (
            <>
              <TableHead align="right" className="whitespace-nowrap">
                Juros
              </TableHead>
              <TableHead align="right" className="whitespace-nowrap">
                Multa
              </TableHead>
              <TableHead align="right" className="whitespace-nowrap">
                Atualização
              </TableHead>
              <TableHead align="right" className="whitespace-nowrap">
                Honorários
              </TableHead>
              <TableHead align="right" className="whitespace-nowrap">
                Total
              </TableHead>
            </>
          ) : (
            <>
              <TableHead align="right">Juros/multa</TableHead>
              <TableHead align="right">Valor atualizado</TableHead>
            </>
          )}
          <TableHead className="whitespace-nowrap">Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {debitosExibicao.map((debito, indice) => {
          const debitoOriginal = debitos[indice] ?? debito;
          const podeMarcar = podeMarcarDebito(debitoOriginal);
          const partes = componentesComposicaoDebito(debito);

          return (
            <TableRow key={debito.id} className={inadimplenciaDebitoRowClassName}>
              <TableCell>
                <Checkbox
                  aria-label={`Incluir ${debito.descricao} na proposta`}
                  checked={marcados.has(debito.id)}
                  disabled={!podeMarcar}
                  onChange={(event) => onAlternarDebito(debito.id, event.target.checked)}
                />
              </TableCell>
              {comEdicao ? (
                <>
                  <CelulaTextoEditavelRelatorio
                    debito={debitoOriginal}
                    parte="descricao"
                    textoExibido={debito.descricao?.trim() || "—"}
                    rotulo="Descrição"
                    alinhamento="left"
                    className="whitespace-nowrap font-medium text-on-surface"
                  />
                  <CelulaTextoEditavelRelatorio
                    debito={debitoOriginal}
                    parte="competencia"
                    textoExibido={competenciaComposicaoDebito(debito)}
                    rotulo="Competência"
                    alinhamento="left"
                  />
                  <CelulaTextoEditavelRelatorio
                    debito={debitoOriginal}
                    parte="vencimento"
                    textoExibido={vencimentoComposicaoDebito(debito)}
                    rotulo="Vencimento"
                    alinhamento="left"
                  />
                  <CelulaMoedaEditavelRelatorio
                    debito={debitoOriginal}
                    parte="valor"
                    valorNumerico={partes.valor}
                    rotulo="Valor original"
                  />
                  <CelulaMoedaEditavelRelatorio
                    debito={debitoOriginal}
                    parte="juros"
                    valorNumerico={partes.juros}
                    rotulo="Juros"
                  />
                  <CelulaMoedaEditavelRelatorio
                    debito={debitoOriginal}
                    parte="multa"
                    valorNumerico={partes.multa}
                    rotulo="Multa"
                  />
                  <CelulaMoedaEditavelRelatorio
                    debito={debitoOriginal}
                    parte="atualiz"
                    valorNumerico={partes.atualiz}
                    rotulo="Atualização monetária"
                  />
                  <CelulaMoedaEditavelRelatorio
                    debito={debitoOriginal}
                    parte="honor"
                    valorNumerico={partes.honor}
                    rotulo="Honorários"
                  />
                  <CelulaMoedaSomenteLeitura valor={partes.total} destaque />
                </>
              ) : (
                <>
                  <TableCell className="whitespace-nowrap font-medium text-on-surface">{debito.descricao}</TableCell>
                  <TableCell className="whitespace-nowrap text-on-surface">{debito.referencia || "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-on-surface">
                    {formatarData(debito.dataVencimento)}
                  </TableCell>
                  <TableCell align="right" className="tabular-nums">
                    {formatarMoeda(debito.valorOriginal || debito.valor)}
                  </TableCell>
                  <TableCell align="right" className="tabular-nums">
                    {formatarMoeda(String(jurosMultaTotal(debito)))}
                  </TableCell>
                  <TableCell align="right" className="tabular-nums font-semibold">
                    {saldoAtualizadoExibicao(debito)}
                  </TableCell>
                </>
              )}
              <TableCell className="whitespace-nowrap">
                <Badge variant={badgeVariantSituacao(debito.situacaoOperacional)} className="whitespace-nowrap">
                  {debito.situacaoOperacional || "—"}
                </Badge>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );

  function listaCartoes(className?: string) {
    return (
      <ul className={`flex flex-col gap-sm${className ? ` ${className}` : ""}`} aria-label={ariaLabel}>
        {debitosExibicao.map((debito, indice) => {
          const debitoOriginal = debitos[indice] ?? debito;
          const podeMarcar = podeMarcarDebito(debitoOriginal);
          return (
            <li
              key={debito.id}
              className="flex flex-col gap-xs rounded-lg border border-border-subtle bg-surface-card p-sm"
            >
              <label className="flex items-start gap-sm">
                <Checkbox
                  className="mt-0.5"
                  aria-label={`Incluir ${debito.descricao} na proposta`}
                  checked={marcados.has(debito.id)}
                  disabled={!podeMarcar}
                  onChange={(event) => onAlternarDebito(debito.id, event.target.checked)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-on-surface">{debito.descricao}</span>
                  <span className="mt-xs block text-body-sm text-on-surface-variant">
                    {debito.referencia} · venc. {formatarData(debito.dataVencimento)}
                  </span>
                </span>
                <Badge variant={badgeVariantSituacao(debito.situacaoOperacional)} className="shrink-0">
                  {debito.situacaoOperacional || "—"}
                </Badge>
              </label>
              <div className="flex flex-wrap justify-between gap-xs ps-8 text-body-sm tabular-nums text-on-surface">
                <span className="font-semibold">Atualizado: {saldoAtualizadoExibicao(debito)}</span>
                <span className="text-on-surface-variant">
                  Orig. {formatarMoeda(debito.valorOriginal || debito.valor)} · enc.{" "}
                  {formatarMoeda(String(jurosMultaTotal(debito)))}
                </span>
              </div>
              {comEdicao ? (
                <p className="ps-8 text-body-sm text-on-surface-variant">
                  Toque nos campos na visualização em tabela (telas maiores) para editar valores e datas.
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    );
  }

  if (layout === "tabela") return tabela;
  if (layout === "lista") return listaCartoes();

  return (
    <>
      <div className="hidden sm:block">{tabela}</div>
      {listaCartoes("sm:hidden")}
    </>
  );
}