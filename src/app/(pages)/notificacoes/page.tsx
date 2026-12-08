"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { NotificationDetailSheet } from "@/components/notificacoes/notification-detail-sheet";
import { NotificationListCard } from "@/components/notificacoes/notification-list-card";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { SkeletonCardList } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { useNotificationAction } from "@/hooks/use-notification-action";
import { useNotificacoes, type NotificacaoUi } from "@/hooks/use-notificacoes";

export default function NotificacoesPage() {
  const { toast } = useToast();
  const router = useRouter();
  const { itens, naoLidas, carregando, recarregar, marcarTodasLidas, lerNotificacao, abrirNotificacao } =
    useNotificacoes();
  const seguirNotificacao = useNotificationAction({ abrirNotificacao, lerNotificacao, router });
  const [listaCompleta, setListaCompleta] = useState<NotificacaoUi[]>([]);
  const [selecionada, setSelecionada] = useState<NotificacaoUi | null>(null);
  const [sheetAberto, setSheetAberto] = useState(false);

  const carregarLista = useCallback(async () => {
    const response = await fetch("/api/notificacoes?limit=50", { credentials: "same-origin" });
    if (!response.ok) return;
    const payload = (await response.json()) as { notificacoes?: NotificacaoUi[] };
    setListaCompleta(payload.notificacoes ?? []);
  }, []);

  useEffect(() => {
    void carregarLista();
  }, [carregarLista, itens.length, naoLidas]);

  function handleSelecionar(item: NotificacaoUi) {
    void (async () => {
      const resultado = await seguirNotificacao(item);
      if (resultado.erro) {
        toast({ variant: "error", title: "Notificação", description: resultado.erro });
      }
      if (resultado.sheet) {
        setSelecionada(resultado.sheet);
        setSheetAberto(true);
      } else if (resultado.sheet === null && !resultado.erro) {
        setListaCompleta((lista) =>
          lista.map((entrada) =>
            entrada.id === item.id ? { ...entrada, lidaEm: entrada.lidaEm ?? new Date().toISOString() } : entrada,
          ),
        );
        void recarregar();
      }
    })();
  }

  const consultarNotificacao = useCallback(
    async (id: number) => {
      const resultado = await lerNotificacao(id);
      if (!resultado.ok) {
        toast({ variant: "error", title: "Notificação", description: resultado.error });
        return resultado;
      }
      if (resultado.notificacao) {
        setListaCompleta((lista) => lista.map((item) => (item.id === id ? resultado.notificacao! : item)));
      }
      return resultado;
    },
    [lerNotificacao, toast],
  );

  return (
    <WorkspaceShell>
      <PageHeader
        icon={Bell}
        title="Notificações internas"
        description="Alertas de retornos, prazo de inadimplência e distribuição de cobrança."
        actions={
          <Button type="button" size="md" variant="secondary" disabled={naoLidas === 0} onClick={() => void marcarTodasLidas().then(() => carregarLista())}>
            Marcar todas como lidas
          </Button>
        }
      />
      <PageContent>
        {carregando && listaCompleta.length === 0 ? (
          <SkeletonCardList rows={6} label="Carregando notificações" />
        ) : listaCompleta.length === 0 ? (
          <EmptyState
            icon={<Icon icon={Bell} size="lg" />}
            title="Nenhuma notificação"
            description="Quando houver retornos, prazos de inadimplência ou redistribuições, os alertas aparecem aqui."
          />
        ) : (
          <ul className="flex flex-col gap-sm">
            {listaCompleta.map((item) => (
              <NotificationListCard
                key={item.id}
                titulo={item.titulo}
                descricao={item.descricao}
                evento={item.evento}
                criadoEm={item.criadoEm}
                relativo={item.relativo}
                lida={Boolean(item.lidaEm)}
                onClick={() => handleSelecionar(item)}
              />
            ))}
          </ul>
        )}
      </PageContent>

      <NotificationDetailSheet
        open={sheetAberto}
        onOpenChange={setSheetAberto}
        notificacao={selecionada}
        onConsultar={consultarNotificacao}
        onAtualizado={() => {
          void carregarLista();
          void recarregar();
        }}
      />
    </WorkspaceShell>
  );
}