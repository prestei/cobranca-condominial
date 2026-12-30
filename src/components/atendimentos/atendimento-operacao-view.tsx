"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AtendimentoPainelCaso } from "@/components/atendimentos/atendimento-painel-caso";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { SkeletonAtendimentosOperacao } from "@/components/ui/skeleton";
import { type Condominio, nomeCondominio } from "@/data/catalogo";
import { Select } from "@/components/ui/input";
import {
  useCadastrosPropostasNegociacao,
  useCadastrosReferencias,
} from "@/context/cadastros-context";
import { contatoResponsavelDaUnidade } from "@/lib/contato-responsavel";
import { FilaNegociacaoIndicador } from "@/components/atendimentos/fila-negociacao-indicador";
import {
  formatarDataHoraLista,
  formatarDataHoraUltimoAtendimentoFila,
  rotuloIdentificacaoUnidade,
  unidadeAguardandoPrimeiroContato,
} from "@/shared/lib/fila-helpers";
import {
  copyAtendimentoOperacao,
  type CopyAtendimentoOperacao,
  type VisaoOperacaoAtendimentos,
} from "@/shared/lib/atendimentos-visao-operacao-copy";
import {
  classeAreaVaziaOperacao,
  classeHeaderOperacaoDesktop,
} from "@/components/atendimentos/atendimento-operacao-layout";
import type { FilaCobrancaItem } from "@/shared/types/fila";
import { CalendarClock, CalendarX2, Handshake, ListOrdered, Scale } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type RecorteFilaAtendente = "todos" | "com_proposta";

type Props = {
  carregando: boolean;
  itens: FilaCobrancaItem[];
  destaqueUnidadeId?: number | null;
  visao?: VisaoOperacaoAtendimentos;
  copy?: CopyAtendimentoOperacao;
  headerActions?: ReactNode;
  condominiosFila?: Condominio[];
  condominioFilaId?: number | null;
  onCondominioFilaChange?: (condominioId: number) => void;
  onNovaProposta?: (item: FilaCobrancaItem, debitoIds?: number[]) => void;
  onEncaminharJuridico?: (item: FilaCobrancaItem) => void;
  onConcluirRetorno?: (item: FilaCobrancaItem) => void;
  onSalvoAtendimento: () => void;
  onRegistrarCompleto?: (unidadeId: number, canal?: "WhatsApp" | "E-mail" | "Telefone") => void;
  filaCarregarMais?: {
    total: number;
    temMais: boolean;
    carregandoMais: boolean;
    onCarregarMais: () => void;
  };
};


function temRetornoAgendado(item: FilaCobrancaItem) {
  return Boolean(item.proximoRetorno?.trim()) && item.retornoSituacao !== "concluido";
}

type IndicadorStatusFila = {
  rotulo: string;
  icone: LucideIcon;
  circulo: string;
};

function indicadorStatusFila(item: FilaCobrancaItem, copy: CopyAtendimentoOperacao): IndicadorStatusFila {
  if (item.negociacao) {
    return {
      rotulo: item.negociacao.indicador,
      icone: Handshake,
      circulo: "bg-primary-container text-on-primary",
    };
  }
  if (temRetornoAgendado(item)) {
    if (item.retornoSituacao === "atrasado") {
      return {
        rotulo: copy.statusRetornoAtrasado,
        icone: CalendarClock,
        circulo: "bg-error-container text-on-error-container",
      };
    }
    if (item.retornoSituacao === "hoje") {
      return {
        rotulo: copy.statusRetornoHoje,
        icone: CalendarClock,
        circulo: "bg-secondary-fixed text-on-secondary-fixed-variant",
      };
    }
    return {
      rotulo: copy.statusRetornoAgendado,
      icone: CalendarClock,
      circulo: "bg-primary-fixed text-primary-container",
    };
  }
  return {
    rotulo: copy.statusSemRetorno,
    icone: CalendarX2,
    circulo: "bg-surface-container-high text-on-surface-variant",
  };
}

function referenciaDataHoraLista(item: FilaCobrancaItem): string | null {
  if (item.ultimoAtendimento?.trim()) return item.ultimoAtendimento;
  if (item.proximoRetorno?.trim()) return item.proximoRetorno;
  return null;
}

export function AtendimentoOperacaoView({
  carregando,
  itens,
  destaqueUnidadeId,
  visao = "atendente",
  copy: copyProp,
  headerActions,
  condominiosFila = [],
  condominioFilaId = null,
  onCondominioFilaChange,
  onNovaProposta,
  onEncaminharJuridico,
  onConcluirRetorno,
  onSalvoAtendimento,
  onRegistrarCompleto,
  filaCarregarMais,
}: Props) {
  const referencias = useCadastrosReferencias();
  const propostasNegociacao = useCadastrosPropostasNegociacao();
  const copy = copyProp ?? copyAtendimentoOperacao(visao);
  const visaoAdvogado = visao === "advogado";
  const itemAtivoClass = visaoAdvogado ? "bg-secondary-fixed/40" : "bg-primary-fixed-dim";
  const [selecionadaId, setSelecionadaId] = useState<number | null>(null);
  const [detalheMobileAberto, setDetalheMobileAberto] = useState(false);
  const ultimoDestaqueAplicadoRef = useRef<number | null>(null);

  const layoutDesktop = () =>
    typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const aoMudar = () => {
      if (mq.matches) setDetalheMobileAberto(false);
    };
    mq.addEventListener("change", aoMudar);
    return () => mq.removeEventListener("change", aoMudar);
  }, []);

  const itensFiltrados = useMemo(() => {
    let lista = itens;
    if (destaqueUnidadeId) {
      const alvo = itens.find((item) => item.unidadeId === destaqueUnidadeId);
      if (alvo && !lista.some((item) => item.unidadeId === destaqueUnidadeId)) {
        lista = [alvo, ...lista];
      }
    }
    return lista;
  }, [destaqueUnidadeId, itens]);

  useEffect(() => {
    if (!destaqueUnidadeId) {
      ultimoDestaqueAplicadoRef.current = null;
    } else if (
      destaqueUnidadeId !== ultimoDestaqueAplicadoRef.current &&
      itensFiltrados.some((item) => item.unidadeId === destaqueUnidadeId)
    ) {
      setSelecionadaId(destaqueUnidadeId);
      ultimoDestaqueAplicadoRef.current = destaqueUnidadeId;
      if (!layoutDesktop()) setDetalheMobileAberto(true);
      return;
    }

    setSelecionadaId((current) => {
      if (current && itensFiltrados.some((item) => item.unidadeId === current)) return current;
      if (layoutDesktop()) return itensFiltrados[0]?.unidadeId ?? null;
      return null;
    });
  }, [destaqueUnidadeId, itensFiltrados]);

  useEffect(() => {
    if (selecionadaId == null) setDetalheMobileAberto(false);
  }, [selecionadaId]);

  const selecionada =
    selecionadaId != null
      ? (itensFiltrados.find((item) => item.unidadeId === selecionadaId) ??
          itens.find((item) => item.unidadeId === selecionadaId) ??
          null)
      : null;

  const totalFila = filaCarregarMais?.total ?? itens.length;
  const exibirSeletorCondominio = condominiosFila.length > 0 && onCondominioFilaChange;
  const aguardandoCondominio = condominiosFila.length > 0 && condominioFilaId == null;
  const filaVazia = !carregando && !aguardandoCondominio && itens.length === 0 && totalFila === 0;
  const exibirCarregandoLista =
    itens.length === 0 && (carregando || (Boolean(destaqueUnidadeId) && totalFila === 0));
  const skeletonTelaCheia =
    aguardandoCondominio || (carregando && itens.length === 0 && condominioFilaId == null);

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-surface-card">
      {skeletonTelaCheia ? (
        <SkeletonAtendimentosOperacao
          className="min-h-0 flex-1"
          label={copy.carregandoFila}
          showHeaderAction={Boolean(headerActions)}
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden min-[1024px]:flex-row">
          <aside
            className={`flex min-h-0 w-full flex-col border-border-subtle min-[1024px]:w-[min(100%,22rem)] min-[1024px]:shrink-0 min-[1024px]:border-r ${
              detalheMobileAberto ? "max-[1023px]:hidden" : "max-[1023px]:flex max-[1023px]:min-h-0 max-[1023px]:flex-1"
            }`}
          >
            <div
              className={`relative z-20 flex shrink-0 flex-col justify-center gap-2 border-b border-border-subtle px-2 py-2 ${classeHeaderOperacaoDesktop} ${
                visaoAdvogado ? "border-l-4 border-l-secondary-container bg-secondary-fixed/25" : "bg-surface-container-low"
              }`}
            >
              {copy.faixaContexto ? (
                <p className="px-1 text-body-sm leading-snug text-on-secondary-fixed-variant">{copy.faixaContexto}</p>
              ) : null}
              {exibirSeletorCondominio && condominioFilaId != null ? (
                <Select
                  aria-label="Condomínio da fila"
                  className="h-9 w-full min-w-0 text-body-sm"
                  value={String(condominioFilaId)}
                  onChange={(event) => {
                    const id = Number(event.target.value);
                    if (Number.isFinite(id) && id > 0) onCondominioFilaChange(id);
                  }}
                >
                  {condominiosFila.map((condominio) => (
                    <option key={condominio.id} value={condominio.id}>
                      {condominio.nome}
                    </option>
                  ))}
                </Select>
              ) : null}
              {headerActions ? (
                <div className="flex shrink-0 items-center justify-end gap-sm">{headerActions}</div>
              ) : null}
            </div>
            <div
              className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain bg-surface-container-low"
              role="list"
              aria-label={copy.listaAria}
            >
              {exibirCarregandoLista ? (
                <div className={classeAreaVaziaOperacao}>
                  <p className="text-center text-body-sm text-on-surface-variant">{copy.carregandoFila}</p>
                </div>
              ) : filaVazia ? (
                <div className={classeAreaVaziaOperacao}>
                  <EmptyState
                    icon={
                      <Icon
                        icon={visaoAdvogado ? Scale : ListOrdered}
                        size="lg"
                        className="text-on-surface-variant"
                      />
                    }
                    title={copy.filtroVazioTitulo}
                    description={copy.filtroVazioDescricao}
                    className="py-0"
                  />
                </div>
              ) : null}
              {!filaVazia && !exibirCarregandoLista ? (
                <>
                  {itensFiltrados.map((item) => {
                const ativo = selecionadaId === item.unidadeId;
                const refData = referenciaDataHoraLista(item);
                const rotuloDataHora =
                  refData && item.ultimoAtendimento?.trim() && refData === item.ultimoAtendimento.trim()
                    ? formatarDataHoraUltimoAtendimentoFila(item.ultimoAtendimento)
                    : formatarDataHoraLista(refData);
                const nomeResponsavel = contatoResponsavelDaUnidade(referencias, item.unidadeId).nome.trim();
                const condominio = nomeCondominio(item.condominioId, referencias);
                const status = indicadorStatusFila(item, copy);
                const conversaNaoLida =
                  unidadeAguardandoPrimeiroContato(
                    { propostasNegociacao },
                    item.unidadeId,
                    item.ultimoAtendimento,
                  ) && !ativo;
                return (
                  <button
                    key={item.unidadeId}
                    type="button"
                    role="listitem"
                    id={`fila-unidade-${item.unidadeId}`}
                    aria-current={ativo ? "true" : undefined}
                    onClick={() => {
                      setSelecionadaId(item.unidadeId);
                      setDetalheMobileAberto(true);
                    }}
                    className={`flex w-full cursor-pointer gap-3 border-b border-border-subtle px-3 py-2.5 text-left transition-colors ${
                      ativo
                        ? itemAtivoClass
                        : conversaNaoLida
                          ? "bg-surface-card hover:bg-surface-container"
                          : "bg-surface-container-low hover:bg-surface-container"
                    }`}
                  >
                    <div
                      className={`flex size-12 shrink-0 items-center justify-center rounded-full ${status.circulo}`}
                      title={status.rotulo}
                      aria-label={status.rotulo}
                    >
                      <Icon icon={status.icone} size="sm" aria-hidden />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`min-w-0 truncate text-body-md ${
                            conversaNaoLida ? "font-semibold text-on-surface" : "font-medium text-on-surface/90"
                          }`}
                        >
                          {nomeResponsavel || rotuloIdentificacaoUnidade(item.identificacao, item.bloco)}
                        </p>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {rotuloDataHora ? (
                            <span
                              className={`text-[11px] leading-[15px] tabular-nums ${
                                conversaNaoLida
                                  ? "font-semibold text-primary-container"
                                  : "text-on-surface-variant"
                              }`}
                            >
                              {rotuloDataHora}
                            </span>
                          ) : null}
                          {conversaNaoLida ? (
                            <span
                              className={`size-2.5 rounded-full ${visaoAdvogado ? "bg-secondary-container" : "bg-primary-container"}`}
                              title={copy.aguardandoPrimeiroContato}
                              aria-label={copy.aguardandoPrimeiroContato}
                            />
                          ) : null}
                        </div>
                      </div>
                      <p className="truncate text-body-sm">
                        {nomeResponsavel ? (
                          <>
                            <span
                              className={
                                conversaNaoLida ? "font-medium text-on-surface-variant" : "text-on-surface-variant"
                              }
                            >
                              {rotuloIdentificacaoUnidade(item.identificacao, item.bloco)}
                            </span>
                            <span className="text-on-surface-variant" aria-hidden>
                              {" "}
                              ·{" "}
                            </span>
                            <span
                              className={
                                conversaNaoLida
                                  ? "text-body-md font-medium text-on-surface-variant/95"
                                  : "text-body-md text-on-surface-variant/95"
                              }
                            >
                              {condominio}
                            </span>
                          </>
                        ) : (
                          <span
                            className={
                              conversaNaoLida
                                ? "text-body-md font-medium text-on-surface-variant/95"
                                : "text-body-md text-on-surface-variant/95"
                            }
                          >
                            {condominio}
                          </span>
                        )}
                      </p>
                      <FilaNegociacaoIndicador negociacao={item.negociacao} className="mt-0.5 truncate" />
                      {visaoAdvogado && item.codigoRe ? (
                        <p className="mt-0.5 truncate text-[11px] font-medium uppercase tracking-wide text-on-surface-variant">
                          Equipe de cobrança · {item.codigoRe}
                        </p>
                      ) : null}
                    </div>
                  </button>
                );
                  })}
                  {filaCarregarMais?.temMais ? (
                    <div className="border-b border-border-subtle px-3 py-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full"
                        disabled={filaCarregarMais.carregandoMais || carregando}
                        onClick={() => filaCarregarMais.onCarregarMais()}
                      >
                        {filaCarregarMais.carregandoMais ? "Carregando…" : "Carregar mais"}
                      </Button>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          </aside>

          <div
            className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden border-t border-border-subtle min-[1024px]:border-t-0 min-[1024px]:border-l ${
              detalheMobileAberto ? "max-[1023px]:flex" : "max-[1023px]:hidden"
            } min-[1024px]:flex`}
          >
            <AtendimentoPainelCaso
                visao={visao}
                copy={copy}
                item={selecionada}
                onNovaProposta={
                  selecionada && onNovaProposta ? () => onNovaProposta(selecionada) : undefined
                }
                onEncaminharJuridico={
                  selecionada && onEncaminharJuridico ? () => onEncaminharJuridico(selecionada) : undefined
                }
                onConcluirRetorno={
                  selecionada &&
                  onConcluirRetorno &&
                  selecionada.proximoRetornoAtendimentoId &&
                  selecionada.retornoSituacao !== "concluido"
                    ? () => onConcluirRetorno(selecionada)
                    : undefined
                }
                onSalvo={onSalvoAtendimento}
                onRegistrarCompleto={onRegistrarCompleto}
                onVoltar={() => setDetalheMobileAberto(false)}
              />
          </div>
        </div>
      )}
    </div>
  );
}
