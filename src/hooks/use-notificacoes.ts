"use client";

import { useCadastrosStatus } from "@/context/cadastros-context";
import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { useAuth } from "@/context/auth-context";
import { NotificacaoInterna } from "@/data/catalogo";

export type NotificacaoUi = NotificacaoInterna & {
  urlRegistro: string | null;
  relativo: string;
};

export type ResultadoConsultaNotificacao =
  | { ok: true; notificacao?: NotificacaoUi }
  | { ok: false; error: string };

function aplicarNotificacaoAtualizada(
  setItens: Dispatch<SetStateAction<NotificacaoUi[]>>,
  setNaoLidas: Dispatch<SetStateAction<number>>,
  id: number,
  notificacao: NotificacaoUi,
) {
  setItens((current) => {
    const anterior = current.find((item) => item.id === id);
    if (anterior && !anterior.lidaEm && notificacao.lidaEm) {
      setNaoLidas((n) => Math.max(0, n - 1));
    }
    return current.map((item) => (item.id === id ? notificacao : item));
  });
}

export function useNotificacoes() {
  const { refetch } = useCadastrosStatus();
  const { user } = useAuth();
  const [itens, setItens] = useState<NotificacaoUi[]>([]);
  const [naoLidas, setNaoLidas] = useState(0);
  const [carregando, setCarregando] = useState(false);

  const recarregar = useCallback(async (signal?: AbortSignal) => {
    if (!user?.userId) {
      setItens([]);
      setNaoLidas(0);
      return;
    }
    setCarregando(true);
    try {
      const fetchOpts = { credentials: "same-origin" as const, signal };
      const [listaRes, contagemRes] = await Promise.all([
        fetch("/api/notificacoes?limit=8", fetchOpts),
        fetch("/api/notificacoes/contagem", fetchOpts),
      ]);
      if (signal?.aborted) return;
      if (listaRes.ok) {
        const payload = (await listaRes.json()) as { notificacoes?: NotificacaoUi[] };
        const lista = payload.notificacoes ?? [];
        setItens(lista);
      }
      if (contagemRes.ok) {
        const payload = (await contagemRes.json()) as { total?: number };
        setNaoLidas(payload.total ?? 0);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      // Rede, recarga do dev ou navegação — não propagar como erro de runtime.
    } finally {
      if (!signal?.aborted) {
        setCarregando(false);
      }
    }
  }, [user?.userId]);

  useEffect(() => {
    const controller = new AbortController();
    void recarregar(controller.signal);
    return () => controller.abort();
  }, [recarregar]);

  const marcarTodasLidas = useCallback(async () => {
    const response = await fetch("/api/notificacoes/marcar-todas-lidas", {
      method: "POST",
      credentials: "same-origin",
    });
    if (!response.ok) return;
    setNaoLidas(0);
    setItens((current) => current.map((item) => ({ ...item, lidaEm: item.lidaEm ?? new Date().toISOString() })));
    void recarregar();
  }, [recarregar]);

  const lerNotificacao = useCallback(
    async (id: number): Promise<ResultadoConsultaNotificacao> => {
      const response = await fetch(`/api/notificacoes/${id}/lida`, {
        method: "POST",
        credentials: "same-origin",
      });
      const payload = (await response.json()) as { error?: string; notificacao?: NotificacaoUi };
      if (!response.ok) {
        return { ok: false, error: payload.error ?? "Não foi possível marcar como lida." };
      }
      if (payload.notificacao) {
        aplicarNotificacaoAtualizada(setItens, setNaoLidas, id, payload.notificacao);
        void refetch();
      }
      return { ok: true, notificacao: payload.notificacao };
    },
    [refetch],
  );

  const abrirNotificacao = useCallback(
    async (id: number): Promise<ResultadoConsultaNotificacao> => {
      const response = await fetch(`/api/notificacoes/${id}/abrir`, { credentials: "same-origin" });
      const payload = (await response.json()) as { error?: string; notificacao?: NotificacaoUi };
      if (!response.ok) {
        return { ok: false, error: payload.error ?? "Não foi possível abrir." };
      }
      if (payload.notificacao) {
        aplicarNotificacaoAtualizada(setItens, setNaoLidas, id, payload.notificacao);
        void refetch();
      }
      return { ok: true, notificacao: payload.notificacao };
    },
    [refetch],
  );

  return {
    itens,
    naoLidas,
    carregando,
    recarregar,
    marcarTodasLidas,
    lerNotificacao,
    abrirNotificacao,
  };
}
