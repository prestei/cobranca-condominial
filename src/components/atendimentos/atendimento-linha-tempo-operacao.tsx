"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { PropostaEdicaoSheet } from "@/components/negociacoes/proposta-edicao-sheet";
import { SkeletonTimeline } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { formatarData } from "@/data/catalogo";
import { useCadastros } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import { podeDecidirStatusProposta } from "@/lib/negociacoes/helpers";
import type { PropostaNegociacaoDetalhe } from "@/lib/negociacoes/detalhe";
import type { EventoHistoricoUnidade } from "@/shared/types/historico-unidade";

const rotuloTipo: Record<EventoHistoricoUnidade["tipo"], string> = {
  tentativa: "Tentativa",
  retorno_concluido: "Retorno",
  redistribuicao: "Distribuição",
  pagamento: "Pagamento",
  pagamento_acordo: "Pag. acordo",
  negociacao: "Negociação",
  decisao_proximo_passo_negociacao: "Próximo passo",
  encaminhamento_juridico: "Jurídico",
  correcao_atendimento: "Correção",
  correcao_unidade: "Correção",
  correcao_proposta: "Status proposta",
  correcao_juridico: "Jurídico",
};

const variantTipo: Record<
  EventoHistoricoUnidade["tipo"],
  "primary" | "secondary" | "success" | "neutral" | "error"
> = {
  tentativa: "primary",
  retorno_concluido: "success",
  redistribuicao: "secondary",
  pagamento: "success",
  pagamento_acordo: "success",
  negociacao: "secondary",
  decisao_proximo_passo_negociacao: "primary",
  encaminhamento_juridico: "secondary",
  correcao_atendimento: "neutral",
  correcao_unidade: "neutral",
  correcao_proposta: "neutral",
  correcao_juridico: "neutral",
};

type Props = {
  unidadeId: number | null;
  /** Incrementar após salvar atendimento para recarregar. */
  refreshNonce?: number;
  acaoTopo?: ReactNode;
  onSalvo?: () => void;
};

function propostaIdEmAnalise(evento: EventoHistoricoUnidade): string | null {
  if (evento.tipo !== "negociacao" || evento.origem !== "negotiation_proposal") return null;
  if (evento.titulo !== "Proposta de negociação") return null;
  const id = evento.registroOrigemId?.trim();
  return id || null;
}

function EventoLinhaTempo({
  evento,
  podeConfirmar,
  confirmandoId,
  onConfirmar,
}: {
  evento: EventoHistoricoUnidade;
  podeConfirmar: boolean;
  confirmandoId: string | null;
  onConfirmar: (propostaId: string) => void;
}) {
  const propostaId = propostaIdEmAnalise(evento);
  const mostrarConfirmar = Boolean(propostaId && podeConfirmar);

  return (
    <article className="flex flex-col gap-xs rounded-md border border-border-subtle bg-surface-card px-md py-sm shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <div className="flex min-w-0 flex-wrap items-center gap-sm">
          <Badge variant={variantTipo[evento.tipo]}>{rotuloTipo[evento.tipo]}</Badge>
          <span className="text-label-md text-on-surface">{evento.titulo}</span>
        </div>
        <time className="shrink-0 text-body-sm tabular-nums text-on-surface-variant" dateTime={evento.dataHora}>
          {formatarData(evento.dataHora)}
        </time>
      </div>
      {evento.meio ? (
        <p className="text-body-sm text-on-surface">
          <span className="text-on-surface-variant">Canal: </span>
          {evento.meio}
        </p>
      ) : null}
      {evento.resultado ? (
        <p className="text-body-sm text-on-surface">
          <span className="text-on-surface-variant">Resultado: </span>
          {evento.resultado}
        </p>
      ) : null}
      {evento.motivo ? (
        <p className="text-body-sm text-on-surface">
          <span className="text-on-surface-variant">Motivo: </span>
          {evento.motivo}
        </p>
      ) : null}
      {evento.proximoPasso ? (
        <p className="text-body-sm text-on-surface">
          <span className="text-on-surface-variant">Próximo passo: </span>
          {evento.proximoPasso}
        </p>
      ) : null}
      {evento.observacao ? (
        <p className="whitespace-pre-wrap text-body-sm text-on-surface-variant">{evento.observacao}</p>
      ) : null}
      {mostrarConfirmar && propostaId ? (
        <div className="mt-xs flex justify-end">
          <Button
            type="button"
            size="sm"
            disabled={confirmandoId === propostaId}
            onClick={() => onConfirmar(propostaId)}
          >
            <Icon icon={Check} size="sm" aria-hidden />
            {confirmandoId === propostaId ? "Abrindo…" : "Confirmar acordo"}
          </Button>
        </div>
      ) : null}
    </article>
  );
}

export function AtendimentoLinhaTempoOperacao({ unidadeId, refreshNonce = 0, acaoTopo, onSalvo }: Props) {
  const cadastros = useCadastros();
  const { toast } = useToast();
  const { permissoes } = usePermissao();
  const podeConfirmar = podeDecidirStatusProposta(permissoes, "Aceita");
  const [eventos, setEventos] = useState<EventoHistoricoUnidade[]>([]);
  const [carregando, setCarregando] = useState(() => unidadeId !== null);
  const [unidadeCarregada, setUnidadeCarregada] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);
  const [sheetAberto, setSheetAberto] = useState(false);
  const [detalheConfirmacao, setDetalheConfirmacao] = useState<PropostaNegociacaoDetalhe | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const pedidoRef = useRef(0);

  const carregar = useCallback(async () => {
    if (unidadeId === null) return;
    const pedido = ++pedidoRef.current;
    setCarregando(true);
    setErro(null);
    try {
      const response = await fetch(`/api/unidades/${unidadeId}/historico`, { credentials: "same-origin" });
      const payload = (await response.json()) as { error?: string; eventos?: EventoHistoricoUnidade[] };
      if (pedido !== pedidoRef.current) return;
      if (!response.ok) {
        setEventos([]);
        setUnidadeCarregada(unidadeId);
        setErro(payload.error ?? "Não foi possível carregar o histórico.");
        return;
      }
      setEventos(payload.eventos ?? []);
      setUnidadeCarregada(unidadeId);
    } catch {
      if (pedido !== pedidoRef.current) return;
      setEventos([]);
      setUnidadeCarregada(unidadeId);
      setErro("Erro ao carregar a linha do tempo.");
    } finally {
      if (pedido === pedidoRef.current) setCarregando(false);
    }
  }, [unidadeId]);

  useEffect(() => {
    if (unidadeId === null) {
      pedidoRef.current += 1;
      setEventos([]);
      setUnidadeCarregada(null);
      setErro(null);
      setCarregando(false);
      return;
    }
    void carregar();
  }, [carregar, refreshNonce, unidadeId]);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [eventos, unidadeId, carregando]);

  useEffect(() => {
    setSheetAberto(false);
    setDetalheConfirmacao(null);
    setConfirmandoId(null);
  }, [unidadeId]);

  async function abrirConfirmacao(propostaId: string) {
    if (confirmandoId) return;
    setConfirmandoId(propostaId);
    try {
      const response = await fetch(`/api/propostas/${propostaId}`, { credentials: "same-origin" });
      const payload = (await response.json()) as {
        error?: string;
        detalhe?: PropostaNegociacaoDetalhe;
      };
      if (!response.ok || !payload.detalhe) {
        toast({
          variant: "error",
          title: "Não foi possível abrir a confirmação",
          description: payload.error,
        });
        return;
      }
      setDetalheConfirmacao(payload.detalhe);
      setSheetAberto(true);
    } finally {
      setConfirmandoId(null);
    }
  }

  const mostrarSkeleton = unidadeId !== null && (carregando || unidadeCarregada !== unidadeId);

  if (unidadeId === null) {
    return (
      <p className="px-md py-lg text-center text-body-sm text-on-surface-variant">
        Selecione uma unidade na fila para ver a linha do tempo.
      </p>
    );
  }

  return (
    <>
      <div
        ref={areaRef}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain bg-surface-subtle px-md py-md"
        aria-label="Linha do tempo da cobrança"
      >
        {acaoTopo}
        {mostrarSkeleton ? (
          <SkeletonTimeline items={4} label="Carregando linha do tempo" />
        ) : erro ? (
          <p className="text-body-sm text-error">{erro}</p>
        ) : eventos.length === 0 ? (
          <p className="text-body-sm text-on-surface-variant">Nenhum evento registrado ainda.</p>
        ) : (
          <ol className="relative flex flex-col gap-md">
            <span
              className="pointer-events-none absolute inset-y-0 left-[11px] w-px bg-border-strong"
              aria-hidden
            />
            {eventos.map((evento) => (
              <li key={evento.id} className="relative pl-7">
                <span
                  className="absolute left-[11px] top-4 size-2.5 -translate-x-1/2 rounded-full border-2 border-surface-subtle bg-primary-container"
                  aria-hidden
                />
                <EventoLinhaTempo
                  evento={evento}
                  podeConfirmar={podeConfirmar}
                  confirmandoId={confirmandoId}
                  onConfirmar={(id) => void abrirConfirmacao(id)}
                />
              </li>
            ))}
          </ol>
        )}
      </div>
      <PropostaEdicaoSheet
        open={sheetAberto}
        onOpenChange={(open) => {
          setSheetAberto(open);
          if (!open) setDetalheConfirmacao(null);
        }}
        detalhe={detalheConfirmacao}
        cadastros={cadastros}
        intent="confirm"
        onSalvo={() => {
          void carregar();
          onSalvo?.();
        }}
      />
    </>
  );
}
