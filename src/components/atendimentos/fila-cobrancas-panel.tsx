"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ImportacaoWizardSheet,
  type ImportacaoWizardHandle,
} from "@/components/importacao-wizard/importacao-wizard-sheet";
import { EncaminhamentoJuridicoSheet } from "@/components/juridico/encaminhamento-juridico-sheet";
import { PropostaNegociacaoSheet } from "@/components/negociacoes/proposta-negociacao-sheet";
import { HistoricoUnidadeSheet } from "@/components/unidades/historico-unidade-sheet";
import {
  AtendimentoOperacaoView,
  type FiltroRapidoFila,
} from "@/components/atendimentos/atendimento-operacao-view";
import { FilaGestaoAdminPanel } from "@/components/atendimentos/fila-gestao-admin-panel";
import { type PeriodValue } from "@/components/period-input";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/empty-state";
import { type TableSortDirection } from "@/components/table";
import { useToast } from "@/components/toast";
import { hojeIso, nomeCondominio } from "@/data/catalogo";
import { useAuth } from "@/context/auth-context";
import { useCadastros, useCadastrosStatus } from "@/hooks/use-cadastros";
import { usePermissao } from "@/hooks/use-permissao";
import type { FilaCobrancaItem, FilaCobrancaResumo, FilaOrdenacaoCampo } from "@/shared/types/fila";

const periodoTodos: PeriodValue = { preset: "todos", de: "", ate: "" };

function deslocarIso(iso: string, dias: number) {
  const data = new Date(`${iso}T00:00:00`);
  data.setDate(data.getDate() + dias);
  const pad = (parte: number) => String(parte).padStart(2, "0");
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}`;
}

/** Atalhos antigos da fila (`?retorno=`) viram o período do chip. */
function periodoDaQuery(retorno: string | null): { periodo: PeriodValue; semRetorno: boolean } | null {
  if (!retorno) return null;
  if (retorno === "todos") return { periodo: periodoTodos, semRetorno: false };
  if (retorno === "hoje") return { periodo: { preset: "hoje", de: "", ate: "" }, semRetorno: false };
  if (retorno === "sem") return { periodo: periodoTodos, semRetorno: true };
  const hoje = hojeIso();
  if (retorno === "atrasado") {
    return { periodo: { preset: "personalizado", de: "", ate: deslocarIso(hoje, -1) }, semRetorno: false };
  }
  if (retorno === "semana") {
    return {
      periodo: { preset: "personalizado", de: deslocarIso(hoje, 1), ate: deslocarIso(hoje, 7) },
      semRetorno: false,
    };
  }
  return null;
}

const PAGE_SIZE_AGRUPADO = 10_000;

function rotuloUnidade(item: FilaCobrancaItem) {
  if (item.bloco) return `${item.identificacao} - ${item.bloco}`;
  return item.identificacao;
}

function FilaCobrancasOperacaoPanel({ topoAcoes, className }: { topoAcoes?: ReactNode; className?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { user } = useAuth();
  const cadastros = useCadastros();
  const { refetch } = useCadastrosStatus();
  const { pode } = usePermissao();
  const podeImportar = pode("importacoes", "criar");
  const importacaoWizardRef = useRef<ImportacaoWizardHandle>(null);
  const atribuicoesKey = cadastros.atribuicoesCobranca
    .map((item) => `${item.id}:${item.encerradoEm ?? ""}:${item.atendenteId}`)
    .join("|");

  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [itens, setItens] = useState<FilaCobrancaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [resumo, setResumo] = useState<FilaCobrancaResumo>({ emCobranca: 0, semResponsavel: 0, retornosHoje: 0 });

  const [appliedPeriodo, setAppliedPeriodo] = useState<PeriodValue>(periodoTodos);
  const [appliedSemRetorno, setAppliedSemRetorno] = useState(false);
  const [filtroRapido, setFiltroRapido] = useState<FiltroRapidoFila>("nenhum");

  const [sortKey, setSortKey] = useState<FilaOrdenacaoCampo | null>(null);
  const [sortDirection, setSortDirection] = useState<Exclude<TableSortDirection, "none">>("asc");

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

  const aplicarQueryInicial = useCallback(() => {
    const retornoQuery = searchParams?.get("retorno");
    const periodoQuery = periodoDaQuery(retornoQuery);
    if (periodoQuery) {
      setAppliedPeriodo(periodoQuery.periodo);
      setAppliedSemRetorno(periodoQuery.semRetorno);
    }
    if (retornoQuery === "atrasado") {
      setFiltroRapido("atrasados");
    }
    const abaLegada = searchParams?.get("aba");
    if (abaLegada === "retornos") {
      setAppliedPeriodo({ preset: "hoje", de: "", ate: "" });
      setAppliedSemRetorno(false);
      setFiltroRapido("nenhum");
    }
    const unidadeQuery = searchParams?.get("unidade");
    const unidadeNum = Number(unidadeQuery);
    if (Number.isFinite(unidadeNum) && unidadeNum > 0) {
      setDestaqueUnidadeId(unidadeNum);
      if (unidadeDeepLinkTratadoRef.current !== unidadeNum) {
        unidadeDeepLinkTratadoRef.current = unidadeNum;
        setAppliedPeriodo(periodoTodos);
        setAppliedSemRetorno(false);
        setFiltroRapido("nenhum");
      }
    }
    const atendimentoQuery = searchParams?.get("atendimento")?.trim();
    if (atendimentoQuery) {
      const atendimento = cadastros.atendimentos.find((item) => item.id === atendimentoQuery);
      if (atendimento) {
        setDestaqueUnidadeId(Number(atendimento.unidadeId));
      }
    }
  }, [cadastros.atendimentos, searchParams]);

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

  const recarregar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      const params = new URLSearchParams();
      params.set("page", "1");
      params.set("pageSize", String(PAGE_SIZE_AGRUPADO));
      if (sortKey) {
        params.set("sort", sortKey);
        params.set("order", sortDirection);
      }

      const filaRes = await fetch(`/api/fila?${params}`, { credentials: "same-origin" });
      const payload = (await filaRes.json()) as {
        error?: string;
        itens?: FilaCobrancaItem[];
        total?: number;
        resumo?: FilaCobrancaResumo;
      };
      if (!filaRes.ok) throw new Error(payload.error ?? "Falha ao carregar a fila.");
      setItens(payload.itens ?? []);
      setTotal(payload.total ?? 0);
      setResumo(payload.resumo ?? { emCobranca: 0, semResponsavel: 0, retornosHoje: 0 });
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Erro ao carregar dados.");
      setItens([]);
      setTotal(0);
    } finally {
      setCarregando(false);
    }
  }, [atribuicoesKey, sortDirection, sortKey]);

  useEffect(() => {
    void recarregar();
  }, [recarregar, user?.userId]);

  function limparFiltros() {
    setAppliedPeriodo(periodoTodos);
    setAppliedSemRetorno(false);
    setFiltroRapido("nenhum");
  }

  function escolherPeriodo(proximo: PeriodValue) {
    setAppliedPeriodo(proximo);
    setAppliedSemRetorno(false);
  }

  function alternarSemRetorno(ativo: boolean) {
    setAppliedSemRetorno(ativo);
    if (ativo) {
      setAppliedPeriodo(periodoTodos);
      setFiltroRapido("nenhum");
    }
  }

  function alternarFiltroRapido(filtro: FiltroRapidoFila) {
    setFiltroRapido(filtro);
    if (filtro !== "nenhum") setAppliedSemRetorno(false);
  }

  function registrarAtendimento(unidadeId: number, canal?: "WhatsApp" | "E-mail" | "Telefone") {
    const params = new URLSearchParams({ novo: "1", unidade: String(unidadeId) });
    if (canal) params.set("canal", canal);
    router.push(`/atendimentos?${params.toString()}`);
  }

  function abrirProposta(item: FilaCobrancaItem, debitoIds?: number[]) {
    setPropostaContexto({
      unidadeId: item.unidadeId,
      condominioId: item.condominioId,
      unidade: rotuloUnidade(item),
      condominio: nomeCondominio(item.condominioId),
      debitoIds,
    });
  }

  function abrirJuridico(item: FilaCobrancaItem) {
    setJuridicoContexto({
      unidadeId: item.unidadeId,
      condominioId: item.condominioId,
      unidade: rotuloUnidade(item),
      condominio: nomeCondominio(item.condominioId),
    });
  }

  function solicitarConcluirRetorno(item: FilaCobrancaItem) {
    if (!pode("atendimentos", "editar") || !item.proximoRetornoAtendimentoId) return;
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
        headerActions={topoAcoes}
        periodo={appliedPeriodo}
        onPeriodoChange={escolherPeriodo}
        semRetorno={appliedSemRetorno}
        onSemRetornoChange={alternarSemRetorno}
        filtroRapido={filtroRapido}
        onFiltroRapidoChange={alternarFiltroRapido}
        onLimparFiltros={limparFiltros}
        onNovaProposta={pode("atendimentos", "criar") ? abrirProposta : undefined}
        onEncaminharJuridico={pode("juridico", "criar") ? abrirJuridico : undefined}
        onConcluirRetorno={pode("atendimentos", "editar") ? solicitarConcluirRetorno : undefined}
        onSalvoAtendimento={() => void recarregar()}
        onRegistrarCompleto={registrarAtendimento}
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
          void refetch();
          void recarregar();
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

/** Atendente: master–detail operacional; administradora: visão por condomínio/atendente/geral. */
export function FilaCobrancasPanel(props: { topoAcoes?: ReactNode; className?: string }) {
  const { pode } = usePermissao();
  if (pode("usuarios", "criar")) {
    return <FilaGestaoAdminPanel className={props.className} />;
  }
  return <FilaCobrancasOperacaoPanel {...props} />;
}