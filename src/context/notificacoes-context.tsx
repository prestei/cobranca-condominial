"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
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

type NotificacoesContextValue = {
  itens: NotificacaoUi[];
  naoLidas: number;
  carregando: boolean;
  recarregar: (signal?: AbortSignal) => Promise<void>;
  marcarTodasLidas: () => Promise<void>;
  lerNotificacao: (id: number) => Promise<ResultadoConsultaNotificacao>;
  abrirNotificacao: (id: number) => Promise<ResultadoConsultaNotificacao>;
};

const NotificacoesContext = createContext<NotificacoesContextValue | null>(null);

export function NotificacoesProvider({ children }: { children: ReactNode }) {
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
        setItens(payload.notificacoes ?? []);
      }
      if (contagemRes.ok) {
        const payload = (await contagemRes.json()) as { total?: number };
        setNaoLidas(payload.total ?? 0);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    } finally {
      if (!signal?.aborted) {
        setCarregando(false);
      }
    }
  }, [user?.userId]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void recarregar(controller.signal);
    }, 1800);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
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

  const lerNotificacao = useCallback(async (id: number): Promise<ResultadoConsultaNotificacao> => {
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
    }
    return { ok: true, notificacao: payload.notificacao };
  }, []);

  const abrirNotificacao = useCallback(async (id: number): Promise<ResultadoConsultaNotificacao> => {
    const response = await fetch(`/api/notificacoes/${id}/abrir`, { credentials: "same-origin" });
    const payload = (await response.json()) as { error?: string; notificacao?: NotificacaoUi };
    if (!response.ok) {
      return { ok: false, error: payload.error ?? "Não foi possível abrir." };
    }
    if (payload.notificacao) {
      aplicarNotificacaoAtualizada(setItens, setNaoLidas, id, payload.notificacao);
    }
    return { ok: true, notificacao: payload.notificacao };
  }, []);

  const value = useMemo(
    () => ({
      itens,
      naoLidas,
      carregando,
      recarregar,
      marcarTodasLidas,
      lerNotificacao,
      abrirNotificacao,
    }),
    [itens, naoLidas, carregando, recarregar, marcarTodasLidas, lerNotificacao, abrirNotificacao],
  );

  return <NotificacoesContext.Provider value={value}>{children}</NotificacoesContext.Provider>;
}

export function useNotificacoes() {
  const ctx = useContext(NotificacoesContext);
  if (!ctx) {
    throw new Error("useNotificacoes deve ser usado dentro de NotificacoesProvider.");
  }
  return ctx;
}