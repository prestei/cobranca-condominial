"use client";

import type { NotificacaoUi, ResultadoConsultaNotificacao } from "@/hooks/use-notificacoes";
import { useCallback } from "react";
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

type Deps = {
  abrirNotificacao: (id: number) => Promise<ResultadoConsultaNotificacao>;
  lerNotificacao: (id: number) => Promise<ResultadoConsultaNotificacao>;
  router: AppRouterInstance;
};

/** Marca como lida e navega ao registro do lembrete; sheet só se não houver destino. */
export function useNotificationAction({ abrirNotificacao, lerNotificacao, router }: Deps) {
  return useCallback(
    async (
      item: NotificacaoUi,
    ): Promise<{ sheet: NotificacaoUi | null; erro?: string }> => {
      let atualizado: NotificacaoUi | undefined;
      const abrir = await abrirNotificacao(item.id);
      if (abrir.ok) {
        atualizado = abrir.notificacao ?? item;
      } else {
        const ler = await lerNotificacao(item.id);
        if (!ler.ok) {
          return { sheet: null, erro: ler.error ?? abrir.error };
        }
        atualizado = ler.notificacao ?? item;
      }

      const destino = atualizado.urlRegistro ?? item.urlRegistro;
      if (destino) {
        router.push(destino);
        return { sheet: null };
      }

      return { sheet: atualizado };
    },
    [abrirNotificacao, lerNotificacao, router],
  );
}