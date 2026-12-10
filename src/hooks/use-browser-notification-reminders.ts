"use client";

import type { NotificacaoUi } from "@/hooks/use-notificacoes";
import { notificationCardSummary } from "@/lib/notificacoes/parse-notification-description";
import { useEffect, useRef } from "react";

function podeExibirNotificacaoSistema(): boolean {
  return typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted";
}

function exibirLembreteSistema(item: NotificacaoUi) {
  if (!podeExibirNotificacaoSistema()) return;
  const corpo = notificationCardSummary(item.descricao, item.evento) || item.descricao;
  try {
    const notificacao = new Notification(item.titulo, {
      body: corpo,
      tag: `cobranca-interna-${item.id}`,
      data: { notificationId: item.id, url: item.urlRegistro ?? "/notificacoes" },
    });
    notificacao.onclick = () => {
      window.focus();
      const url = item.urlRegistro ?? "/notificacoes";
      window.location.assign(url.startsWith("/") ? url : `/${url}`);
      notificacao.close();
    };
  } catch {
    /* política do navegador ou ambiente sem suporte */
  }
}

/**
 * Mostra lembrete nativo do SO quando entram novas notificações não lidas (polling in-app).
 * Complementa o som; exige permissão já concedida no navegador.
 */
export function useBrowserNotificationReminders(itens: NotificacaoUi[], carregando: boolean) {
  const vistos = useRef<Set<number>>(new Set());
  const viuCarregamento = useRef(false);
  const baselineDefinido = useRef(false);

  useEffect(() => {
    if (carregando) {
      viuCarregamento.current = true;
      return;
    }
    if (!viuCarregamento.current) return;

    const naoLidas = itens.filter((item) => !item.lidaEm);
    if (!baselineDefinido.current) {
      for (const item of naoLidas) vistos.current.add(item.id);
      baselineDefinido.current = true;
      return;
    }

    for (const item of naoLidas) {
      if (vistos.current.has(item.id)) continue;
      vistos.current.add(item.id);
      exibirLembreteSistema(item);
    }

    for (const item of itens) {
      if (item.lidaEm) vistos.current.add(item.id);
    }
  }, [itens, carregando]);
}

export function exibirLembreteSistemaDePayload(titulo: string, corpo: string, url: string, tag: string) {
  if (!podeExibirNotificacaoSistema()) return;
  try {
    const notificacao = new Notification(titulo, { body: corpo, tag, data: { url } });
    notificacao.onclick = () => {
      window.focus();
      window.location.assign(url.startsWith("/") ? url : `/${url}`);
      notificacao.close();
    };
  } catch {
    /* noop */
  }
}