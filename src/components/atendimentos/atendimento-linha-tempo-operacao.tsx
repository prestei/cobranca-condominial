"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { HistoricoLinhaTempo } from "@/components/unidades/historico-linha-tempo";
import { useCadastros } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import { propostaAtivaPainelNegociacao } from "@/shared/lib/proposta-helpers";
import type { EventoHistoricoUnidade, HistoricoUnidadeReferencia } from "@/shared/types/historico-unidade";

type Props = {
  unidadeId: number | null;
  /** Incrementar após salvar atendimento para recarregar. */
  refreshNonce?: number;
  acaoTopo?: ReactNode;
  onSalvo?: () => void;
};

const referenciaVazia = (unidadeId: number): HistoricoUnidadeReferencia => ({
  unidade: {
    id: unidadeId,
    condominioId: 0,
    identificacao: "—",
    bloco: "",
    tipo: "",
    status: "",
    situacao: "",
  },
  condominio: { id: 0, nome: "—" },
  cobranca: {
    situacao: "—",
    reResponsavel: null,
    totalTentativas: 0,
    ultimoContato: null,
    debitosAbertos: 0,
    valorAberto: 0,
  },
  debitos: [],
});

function propostaIdEmAnalise(evento: EventoHistoricoUnidade): string | null {
  if (evento.tipo !== "negociacao" || evento.origem !== "negotiation_proposal") return null;
  if (evento.titulo !== "Proposta de negociação") return null;
  const id = evento.registroOrigemId?.trim();
  return id || null;
}

export function AtendimentoLinhaTempoOperacao({ unidadeId, refreshNonce = 0, acaoTopo }: Props) {
  const router = useRouter();
  const cadastros = useCadastros();
  const { pode } = usePermissao();
  const podeIrNegociacao = pode("negociacoes", "ler") || pode("atendimentos", "ler");
  const [referencia, setReferencia] = useState<HistoricoUnidadeReferencia | null>(null);
  const [eventos, setEventos] = useState<EventoHistoricoUnidade[]>([]);
  const [carregando, setCarregando] = useState(() => unidadeId !== null);
  const [unidadeCarregada, setUnidadeCarregada] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const pedidoRef = useRef(0);

  const carregar = useCallback(async (opcoes?: { silencioso?: boolean }) => {
    if (unidadeId === null) return;
    const pedido = ++pedidoRef.current;
    if (!opcoes?.silencioso) setCarregando(true);
    setErro(null);
    try {
      const response = await fetch(`/api/unidades/${unidadeId}/historico`, { credentials: "same-origin" });
      const payload = (await response.json()) as {
        error?: string;
        referencia?: HistoricoUnidadeReferencia;
        eventos?: EventoHistoricoUnidade[];
      };
      if (pedido !== pedidoRef.current) return;
      if (!response.ok) {
        setReferencia(null);
        setEventos([]);
        setUnidadeCarregada(unidadeId);
        setErro(payload.error ?? "Não foi possível carregar o histórico.");
        return;
      }
      setReferencia(payload.referencia ?? null);
      setEventos(payload.eventos ?? []);
      setUnidadeCarregada(unidadeId);
    } catch {
      if (pedido !== pedidoRef.current) return;
      setReferencia(null);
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
      setReferencia(null);
      setEventos([]);
      setUnidadeCarregada(null);
      setErro(null);
      setCarregando(false);
      return;
    }
    void carregar();
  }, [carregar, refreshNonce, unidadeId]);

  useEffect(() => {
    if (unidadeId === null) return;
    const id = window.setInterval(() => void carregar({ silencioso: true }), 45_000);
    return () => window.clearInterval(id);
  }, [carregar, unidadeId]);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [eventos, unidadeId, carregando]);

  const propostaIdNegociacaoAberta = useMemo(() => {
    if (unidadeId === null) return null;
    const daLinha = eventos.map((evento) => propostaIdEmAnalise(evento)).find((id) => id);
    if (daLinha) return daLinha;
    const doCadastro = cadastros.propostasNegociacao
      .filter((item) => item.unidadeId === unidadeId && propostaAtivaPainelNegociacao(item))
      .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))[0];
    return doCadastro ? String(doCadastro.id) : null;
  }, [cadastros.propostasNegociacao, eventos, unidadeId]);

  function irParaNegociacao(propostaId: string) {
    router.push(`/negociacoes?proposta=${encodeURIComponent(propostaId)}`);
  }

  const mostrarSkeleton = unidadeId !== null && (carregando || unidadeCarregada !== unidadeId);

  if (unidadeId === null) {
    return (
      <p className="px-md py-lg text-center text-body-sm text-on-surface-variant">
        Selecione uma unidade na fila para ver a linha do tempo.
      </p>
    );
  }

  const referenciaLinha = referencia ?? referenciaVazia(unidadeId);

  return (
    <div
      ref={areaRef}
      className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-md py-md"
      aria-label="Linha do tempo da cobrança"
    >
      {acaoTopo}
      {podeIrNegociacao && propostaIdNegociacaoAberta ? (
        <div className="mb-sm flex justify-end">
          <Button
            type="button"
            size="sm"
            onClick={() => irParaNegociacao(propostaIdNegociacaoAberta)}
          >
            <Icon icon={ArrowRight} size="sm" aria-hidden />
            Ir para negociação
          </Button>
        </div>
      ) : null}
      <HistoricoLinhaTempo
        referencia={referenciaLinha}
        eventos={eventos}
        loading={mostrarSkeleton}
        erro={erro}
      />
    </div>
  );
}