import type { NotificacaoInterna } from "@/data/catalogo";

/** Push web desativado; notificações permanecem in-app (sino e polling). */
export async function dispatchPushForInternalNotification(_item: NotificacaoInterna): Promise<void> {
  return;
}