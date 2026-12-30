"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ImportacaoWizardSheet,
  type ImportacaoWizardHandle,
} from "@/components/importacao-wizard/importacao-wizard-sheet";
import { EncaminhamentoJuridicoSheet } from "@/components/juridico/encaminhamento-juridico-sheet";
import { PropostaNegociacaoSheet } from "@/components/negociacoes/proposta-negociacao-sheet";
import { HistoricoUnidadeSheet } from "@/components/unidades/historico-unidade-sheet";
import { AtendimentoOperacaoView } from "@/components/atendimentos/atendimento-operacao-view";
import { FilaGestaoAdminPanel } from "@/components/atendimentos/fila-gestao-admin-panel";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { type TableSortDirection } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { escopoCondominios, nomeCondominio } from "@/data/catalogo";
import { useAuth } from "@/context/auth-context";
import { useCadastros, useCadastrosAtendimentos, useCadastrosStatus } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import { useVisaoAtendimentosOperacao } from "@/hooks/use-visao-atendimentos";
import {
  podeNovaPropostaNaFila,
  podeRegistrarPalitagemNaFila,
  podeSolicitarJuridicoNaFila,
  temPermissao,
} from "@/lib/permissions/check";
import {
  FILA_OPERACAO_ORDENACAO_PADRAO,
  FILA_PAGE_SIZE_PADRAO,
  type FilaCobrancaItem,
  type FilaCobrancaResumo,
  type FilaOrdenacaoCampo,
} from "@/shared/types/fila";
import { rotuloIdentificacaoUnidade } from "@/shared/lib/fila-helpers";
import { createCoalescedFetcher } from "@/lib/client/coalesced-fetch";
import { useAtendimentoFilaCondominio } from "@/hooks/use-atendimento-fila-condominio";
import {
  lerCondominioFilaAtendimentoSalvo,
  salvarCondominioFilaAtendimento,
} from "@/shared/lib/atendimento-fila-condominio-local";

const INTERVALO_MINIMO_REFRESH_FOCUS_MS = 8_000;

type AbrirRegistrarContato = (unidadeId: number, canal?: "WhatsApp" | "E-mail" | "Telefone") => void;

function mesclarItensFila(anteriores: FilaCobrancaItem[], novos: FilaCobrancaItem[]) {
  if (novos.length === 0) return anteriores;
  const ids = new Set(anteriores.map((item) => item.unidadeId));
  const incremento = novos.filter((item) => !ids.has(item.unidadeId));
  if (incremento.length === 0) return anteriores;
  return [...anteriores, ...incremento];
}

function FilaCobrancasOperacaoPanel({
  topoAcoes,
  className,
  onAbrirRegistrarContato,
  recarregarFilaToken,
}: {
  topoAcoes?: ReactNode;
  className?: string;
  onAbrirRegistrarContato?: AbrirRegistrarContato;
  recarregarFilaToken?: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { user } = useAuth();
  const cadastros = useCadastros();
  const atendimentos = useCadastrosAtendimentos();
  const { refetch, refetchDadosAtendimentoCondominio, sincronizarAposNegociacao } = useCadastrosStatus();
  const { visao, copy } = useVisaoAtendimentosOperacao();
  const { permissoes, pode } = usePermissao();
  const podeImportar = pode("importacoes", "criar");
  const podePropostaFila = podeNovaPropostaNaFila(permissoes);
  const podeJuridicoFila = podeSolicitarJuridicoNaFila(permissoes);
  const podeEditarAtendimento = temPermissao(permissoes, "atendimentos", "editar");
  const importacaoWizardRef = useRef<ImportacaoWizardHandle>(null);
  const atribuicoesKey = cadastros.atribuicoesCobranca
    .map((item) => `${item.id}:${item.encerradoEm ?? ""}:${item.atendenteId}`)
    .join("|");

  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [itens, setItens] = useState<FilaCobrancaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [resumo, setResumo] = useState<FilaCobrancaResumo>({ emCobranca: 0, semResponsavel: 0, retornosHoje: 0 });

  const [condominioFilaId, setCondominioFilaId] = useState<number | null>(null);
  const [paginaCarregada, setPaginaCarregada] = useState(1);
  const [carregandoMais, setCarregandoMais] = useState(false);

  const condominiosFila = useMemo(() => {
    if (!user?.userId) return [];
    return escopoCondominios(cadastros, user.userId)
      .slice()
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [cadastros, user?.userId]);

  useAtendimentoFilaCondominio(condominioFilaId);

  useEffect(() => {
    if (!user?.userId) return;
    const condoNaUrl = Number(searchParams?.get("condominio"));
    const unidadeNaUrl = Number(searchParams?.get("unidade"));
    const condoDaUnidadeUrl =
    Number.isFinite(unidadeNaUrl) && unidadeNaUrl > 0
      ? cadastros.unidades.find((item) => item.id === unidadeNaUrl)?.condominioId
      : undefined;
  const condoPrioritario =
    condoDaUnidadeUrl != null && condoDaUnidadeUrl > 0
      ? condoDaUnidadeUrl
      : Number.isFinite(condoNaUrl) && condoNaUrl > 0
        ? condoNaUrl
        : null;

    if (condominiosFila.length === 0 && condoPrioritario == null) return;

    setCondominioFilaId((atual) => {
      if (condoPrioritario != null && condoPrioritario > 0) {
        return condoPrioritario;
      }
      if (atual != null && condominiosFila.some((item) => item.id === atual)) return atual;
      const salvo = lerCondominioFilaAtendimentoSalvo(user.userId);
      if (salvo != null && condominiosFila.some((item) => item.id === salvo)) return salvo;
      return condominiosFila[0]?.id ?? atual;
    });
  }, [cadastros.unidades, condominiosFila, searchParams, user?.userId]);

  useEffect(() => {
    if (!user?.userId || condominioFilaId == null) return;
    salvarCondominioFilaAtendimento(user.userId, condominioFilaId);
  }, [condominioFilaId, user?.userId]);

  const [sortKey, setSortKey] = useState<FilaOrdenacaoCampo | null>(FILA_OPERACAO_ORDENACAO_PADRAO.sort);
  const [sortDirection, setSortDirection] = useState<Exclude<TableSortDirection, "none">>(
    FILA_OPERACAO_ORDENACAO_PADRAO.order,
  );

  const [historicoUnidadeId, setHistoricoUnidadeId] = useState<number | null>(null);
  const [historicoRotulo, setHistoricoRotulo] = useState<{ unidade: string; condominio: string } | null>(null);
  const [propostaContexto, setPropostaContexto] = useState<{
    unidadeId: number;
    condominioId: number;
    unidade: string;
    condominio: string;
    debitoIds?: number[];
  } | null>(null);
  const [juridicoContexto, setJuridicoContexto] = useState<{
    unidadeId: number;
    condominioId: number;
    unidade: string;
    condominio: string;
  } | null>(null);
  const [concluirAtendimentoId, setConcluirAtendimentoId] = useState<string | null>(null);
  const [destaqueUnidadeId, setDestaqueUnidadeId] = useState<number | null>(null);
  const unidadeDeepLinkTratadoRef = useRef<number | null>(null);
  const unidadeDeepLinkRecargasRef = useRef(0);

  useEffect(() => {
    if (!destaqueUnidadeId) return;
    const unidade = cadastros.unidades.find((item) => item.id === destaqueUnidadeId);
    if (unidade) setCondominioFilaId(unidade.condominioId);
  }, [cadastros.unidades, destaqueUnidadeId]);
  const filaFetchCoalesced = useRef(createCoalescedFetcher()).current;
  const atribuicoesObservadasRef = useRef<string | null>(null);
  const ultimaCargaFilaEmRef = useRef(0);

  const aplicarQueryInicial = useCallback(() => {
    const unidadeQuery = searchParams?.get("unidade");
    const unidadeNum = Number(unidadeQuery);
    if (Number.isFinite(unidadeNum) && unidadeNum > 0) {
      setDestaqueUnidadeId(unidadeNum);
      if (unidadeDeepLinkTratadoRef.current !== unidadeNum) {
        unidadeDeepLinkTratadoRef.current = unidadeNum;
      }
    }
    const atendimentoQuery = searchParams?.get("atendimento")?.trim();
    if (atendimentoQuery) {
      const atendimento = atendimentos.find((item) => item.id === atendimentoQuery);
      if (atendimento) {
        setDestaqueUnidadeId(Number(atendimento.unidadeId));
      }
    }
  }, [atendimentos, searchParams]);

  useEffect(() => {
    aplicarQueryInicial();
  }, [aplicarQueryInicial]);

  useEffect(() => {
    if (!destaqueUnidadeId || carregando) return;
    const idDestaque = destaqueUnidadeId;
    if (!itens.some((item) => item.unidadeId === idDestaque)) return;
    const alvo = document.getElementById(`fila-unidade-${idDestaque}`);
    alvo?.scrollIntoView({ block: "center", behavior: "smooth" });
    setDestaqueUnidadeId(null);
    if (searchParams?.get("unidade")) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("unidade");
      const qs = params.toString();
      router.replace(qs ? `/atendimentos?${qs}` : "/atendimentos");
    }
  }, [carregando, destaqueUnidadeId, itens, router, searchParams]);

  const buscarPaginaFila = useCallback(
    async (
      pagina: number,
      opcoes?: {
        pageSize?: number;
        silencioso?: boolean;
        append?: boolean;
        coalescer?: boolean;
      },
    ) => {
      if (!condominioFilaId) return null;
      const pageSize = opcoes?.pageSize ?? FILA_PAGE_SIZE_PADRAO;
      const params = new URLSearchParams();
      params.set("page", String(pagina));
      params.set("pageSize", String(pageSize));
      params.set("condominioId", String(condominioFilaId));
      if (sortKey) {
        params.set("sort", sortKey);
        params.set("order", sortDirection);
      }

      const unidadeQuery = searchParams?.get("unidade")?.trim();
      if (unidadeQuery) {
        params.set("unidadeDestaque", unidadeQuery);
        params.set("_fresh", String(Date.now()));
      }
      const paramsKey = params.toString();
      const executar = async (signal: AbortSignal) => {
        const filaRes = await fetch(`/api/fila?${params}`, {
          credentials: "same-origin",
          signal,
          cache: "no-store",
        });
        const payload = (await filaRes.json()) as {
          error?: string;
          itens?: FilaCobrancaItem[];
          total?: number;
          resumo?: FilaCobrancaResumo;
        };
        if (!filaRes.ok) throw new Error(payload.error ?? "Falha ao carregar a fila.");
        return payload;
      };

      if (opcoes?.coalescer === false) {
        return executar(new AbortController().signal);
      }
      return filaFetchCoalesced(paramsKey, executar);
    },
    [condominioFilaId, filaFetchCoalesced, searchParams, sortDirection, sortKey],
  );

  /** Após iniciar atendimento, atribuição/situação podem chegar na API logo depois da 1ª carga — reconsulta a fila. */
  useEffect(() => {
    const unidadeQuery = searchParams?.get("unidade");
    if (!unidadeQuery?.trim() || carregando) return;
    const idDestaque = destaqueUnidadeId ?? Number(unidadeQuery);
    if (!Number.isFinite(idDestaque) || idDestaque <= 0) return;
    if (itens.some((item) => item.unidadeId === idDestaque)) {
      unidadeDeepLinkRecargasRef.current = 0;
      return;
    }
    if (unidadeDeepLinkRecargasRef.current >= 3) return;
    const atrasoMs = unidadeDeepLinkRecargasRef.current === 0 ? 300 : 1_200;
    unidadeDeepLinkRecargasRef.current += 1;
    const timer = window.setTimeout(() => {
      void buscarPaginaFila(1, { coalescer: false, silencioso: true }).then((resultado) => {
        if (!resultado) return;
        ultimaCargaFilaEmRef.current = Date.now();
        setItens(resultado.itens ?? []);
        setTotal(resultado.total ?? 0);
        setResumo(resultado.resumo ?? { emCobranca: 0, semResponsavel: 0, retornosHoje: 0 });
        setPaginaCarregada(
          Math.max(1, Math.ceil((resultado.itens?.length ?? 0) / FILA_PAGE_SIZE_PADRAO)),
        );
      });
    }, atrasoMs);
    return () => window.clearTimeout(timer);
  }, [buscarPaginaFila, carregando, destaqueUnidadeId, itens, searchParams]);

  const recarregar = useCallback(
    async (opcoes?: { silencioso?: boolean; forcarRede?: boolean }) => {
      if (!condominioFilaId) return;
      const quantidadeExibida = opcoes?.silencioso ? Math.max(itens.length, FILA_PAGE_SIZE_PADRAO) : FILA_PAGE_SIZE_PADRAO;
      const pagina = 1;
      try {
        if (!opcoes?.silencioso) setCarregando(true);
        if (!opcoes?.silencioso) setErro("");
        const coalescer = opcoes?.forcarRede !== true;
        let resultado = await buscarPaginaFila(pagina, {
          pageSize: quantidadeExibida,
          silencioso: opcoes?.silencioso,
          coalescer,
        });

        if (!resultado && coalescer) {
          resultado = await buscarPaginaFila(pagina, {
            pageSize: quantidadeExibida,
            silencioso: opcoes?.silencioso,
            coalescer: false,
          });
        }

        if (!resultado) return;

        ultimaCargaFilaEmRef.current = Date.now();
        setItens(resultado.itens ?? []);
        setTotal(resultado.total ?? 0);
        setResumo(resultado.resumo ?? { emCobranca: 0, semResponsavel: 0, retornosHoje: 0 });
        setPaginaCarregada(
          Math.max(1, Math.ceil((resultado.itens?.length ?? 0) / FILA_PAGE_SIZE_PADRAO)),
        );
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (!opcoes?.silencioso) {
          setErro(error instanceof Error ? error.message : "Erro ao carregar dados.");
          setItens([]);
          setTotal(0);
          setPaginaCarregada(1);
        }
      } finally {
        if (!opcoes?.silencioso) setCarregando(false);
      }
    },
    [buscarPaginaFila, condominioFilaId, itens.length],
  );

  const carregarMaisFila = useCallback(async () => {
    if (carregandoMais || carregando) return;
    if (itens.length >= total) return;

    const proximaPagina = paginaCarregada + 1;
    try {
      setCarregandoMais(true);
      setErro("");
      const resultado = await buscarPaginaFila(proximaPagina, { coalescer: false });
      if (!resultado) return;

      ultimaCargaFilaEmRef.current = Date.now();
      setItens((atual) => mesclarItensFila(atual, resultado.itens ?? []));
      setTotal(resultado.total ?? total);
      setResumo(resultado.resumo ?? resumo);
      setPaginaCarregada(proximaPagina);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setErro(error instanceof Error ? error.message : "Erro ao carregar mais itens.");
    } finally {
      setCarregandoMais(false);
    }
  }, [
    buscarPaginaFila,
    carregando,
    carregandoMais,
    itens.length,
    paginaCarregada,
    resumo,
    total,
  ]);

  useEffect(() => {
    if (!user?.userId || condominioFilaId == null) return;
    const vindoDeIniciar = Boolean(searchParams?.get("unidade")?.trim());
    if (vindoDeIniciar) void refetch();
    void recarregar({ forcarRede: vindoDeIniciar });
  }, [condominioFilaId, recarregar, refetch, searchParams, user?.userId]);

  useEffect(() => {
    if (!user?.userId || recarregarFilaToken == null || recarregarFilaToken < 1) return;
    void recarregar({ silencioso: true });
  }, [recarregarFilaToken, recarregar, user?.userId]);

  useEffect(() => {
    if (!user?.userId) return;
    if (atribuicoesObservadasRef.current === null) {
      atribuicoesObservadasRef.current = atribuicoesKey;
      return;
    }
    if (atribuicoesObservadasRef.current === atribuicoesKey) return;
    atribuicoesObservadasRef.current = atribuicoesKey;
    void recarregar({ silencioso: true });
  }, [atribuicoesKey, recarregar, user?.userId]);

  function alterarCondominioFila(condominioId: number) {
    if (!Number.isFinite(condominioId) || condominioId <= 0) return;
    setCondominioFilaId(condominioId);
  }

  useEffect(() => {
    setPaginaCarregada(1);
    setItens([]);
    setTotal(0);
  }, [condominioFilaId]);

  useEffect(() => {
    if (!user?.userId) return;
    const id = window.setInterval(() => {
      void recarregar({ silencioso: true });
    }, 45_000);
    return () => window.clearInterval(id);
  }, [condominioFilaId, recarregar, user?.userId]);

  useEffect(() => {
    if (!user?.userId) return;
    const atualizarAoVoltar = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - ultimaCargaFilaEmRef.current < INTERVALO_MINIMO_REFRESH_FOCUS_MS) return;
      void recarregar({ silencioso: true });
    };
    window.addEventListener("focus", atualizarAoVoltar);
    document.addEventListener("visibilitychange", atualizarAoVoltar);
    return () => {
      window.removeEventListener("focus", atualizarAoVoltar);
      document.removeEventListener("visibilitychange", atualizarAoVoltar);
    };
  }, [recarregar, user?.userId]);

  function registrarAtendimento(unidadeId: number, canal?: "WhatsApp" | "E-mail" | "Telefone") {
    if (onAbrirRegistrarContato) {
      onAbrirRegistrarContato(unidadeId, canal);
      return;
    }
    const params = new URLSearchParams({ novo: "1", unidade: String(unidadeId) });
    if (canal) params.set("canal", canal);
    router.push(`/atendimentos?${params.toString()}`);
  }

  function abrirProposta(item: FilaCobrancaItem, debitoIds?: number[]) {
    setPropostaContexto({
      unidadeId: item.unidadeId,
      condominioId: item.condominioId,
      unidade: rotuloIdentificacaoUnidade(item.identificacao, item.bloco, { separador: " - " }),
      condominio: nomeCondominio(item.condominioId, cadastros),
      debitoIds,
    });
  }

  function abrirJuridico(item: FilaCobrancaItem) {
    setJuridicoContexto({
      unidadeId: item.unidadeId,
      condominioId: item.condominioId,
      unidade: rotuloIdentificacaoUnidade(item.identificacao, item.bloco, { separador: " - " }),
      condominio: nomeCondominio(item.condominioId, cadastros),
    });
  }

  function solicitarConcluirRetorno(item: FilaCobrancaItem) {
    if (!podeEditarAtendimento || !item.proximoRetornoAtendimentoId) return;
    setConcluirAtendimentoId(item.proximoRetornoAtendimentoId);
  }

  async function confirmarConcluirRetorno() {
    if (!concluirAtendimentoId) return;
    try {
      const response = await fetch(`/api/atendimentos/${encodeURIComponent(concluirAtendimentoId)}/concluir-retorno`, {
        method: "POST",
        credentials: "same-origin",
      });
      const payload = (await response.json()) as { error?: string; atendimento?: { id: string } };
      if (!response.ok) throw new Error(payload.error ?? "Não foi possível concluir o retorno.");
      if (payload.atendimento) {
        void refetch()
      }
      toast({ variant: "success", title: "Retorno concluído" });
      setConcluirAtendimentoId(null);
      void recarregar();
    } catch (error) {
      toast({
        variant: "error",
        title: "Falha ao concluir retorno",
        description: error instanceof Error ? error.message : undefined,
      });
    }
  }

  if (erro) {
    return (
      <EmptyState
        title="Não foi possível carregar"
        description={erro}
        action={
          <Button type="button" onClick={() => void recarregar()}>
            Tentar de novo
          </Button>
        }
      />
    );
  }

  return (
    <div className={`flex h-full min-h-0 w-full flex-col ${className ?? ""}`}>
      <AtendimentoOperacaoView
        carregando={carregando}
        itens={itens}
        destaqueUnidadeId={destaqueUnidadeId}
        visao={visao}
        copy={copy}
        headerActions={topoAcoes}
        condominiosFila={condominiosFila}
        condominioFilaId={condominioFilaId}
        onCondominioFilaChange={alterarCondominioFila}
        filaCarregarMais={{
          total,
          temMais: itens.length < total,
          carregandoMais,
          onCarregarMais: () => void carregarMaisFila(),
        }}
        onNovaProposta={podePropostaFila ? abrirProposta : undefined}
        onEncaminharJuridico={podeJuridicoFila ? abrirJuridico : undefined}
        onConcluirRetorno={podeEditarAtendimento ? solicitarConcluirRetorno : undefined}
        onRegistrarCompleto={podeRegistrarPalitagemNaFila(permissoes) ? registrarAtendimento : undefined}
        onSalvoAtendimento={() => {
          void recarregar({ silencioso: true });
          if (condominioFilaId) void refetchDadosAtendimentoCondominio(condominioFilaId);
        }}
      />

      <HistoricoUnidadeSheet
        unidadeId={historicoUnidadeId}
        tituloUnidade={historicoRotulo?.unidade}
        tituloCondominio={historicoRotulo?.condominio}
        onClose={() => {
          setHistoricoUnidadeId(null);
          setHistoricoRotulo(null);
        }}
      />
      <PropostaNegociacaoSheet
        unidadeId={propostaContexto?.unidadeId ?? null}
        condominioId={propostaContexto?.condominioId ?? null}
        tituloUnidade={propostaContexto?.unidade}
        tituloCondominio={propostaContexto?.condominio}
        debitoIdsIniciais={propostaContexto?.debitoIds ?? null}
        onClose={() => setPropostaContexto(null)}
        onSalvo={() => {
          void recarregar({ silencioso: true });
          void sincronizarAposNegociacao();
        }}
      />
      <EncaminhamentoJuridicoSheet
        unidadeId={juridicoContexto?.unidadeId ?? null}
        condominioId={juridicoContexto?.condominioId ?? null}
        tituloUnidade={juridicoContexto?.unidade}
        tituloCondominio={juridicoContexto?.condominio}
        onClose={() => setJuridicoContexto(null)}
      />

      <ConfirmDialog
        open={concluirAtendimentoId !== null}
        onOpenChange={(open) => {
          if (!open) setConcluirAtendimentoId(null);
        }}
        title="Concluir retorno agendado?"
        description="O retorno será marcado como realizado. A data prevista permanece no histórico."
        confirmLabel="Concluir"
        cancelLabel="Cancelar"
        onConfirm={() => void confirmarConcluirRetorno()}
      />

      {podeImportar ? (
        <ImportacaoWizardSheet
          ref={importacaoWizardRef}
          moduloInicial="debitos"
          moduloTravado
          onConcluida={() => void recarregar()}
        />
      ) : null}
    </div>
  );
}

/** Atendente: master–detail operacional; administradora: visão por condomínio e por negociador. */
export function FilaCobrancasPanel(props: {
  topoAcoes?: ReactNode;
  className?: string;
  onAbrirRegistrarContato?: AbrirRegistrarContato;
  /** Incrementar após registrar contato fora do painel da fila para recarregar a lista. */
  recarregarFilaToken?: number;
}) {
  const { pode } = usePermissao();
  if (pode("usuarios", "criar")) {
    return <FilaGestaoAdminPanel className={props.className} />;
  }
  return (
    <FilaCobrancasOperacaoPanel
      topoAcoes={props.topoAcoes}
      className={props.className}
      onAbrirRegistrarContato={props.onAbrirRegistrarContato}
      recarregarFilaToken={props.recarregarFilaToken}
    />
  );
}