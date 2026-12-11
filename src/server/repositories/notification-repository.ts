import { NotificacaoFalha, NotificacaoInterna } from "@/data/catalogo";
import { prisma } from "@/lib/db/prisma";
import {
  dateFromIsoDateTime,
  mapNotificationFailureToFalha,
  mapNotificationToNotificacao,
} from "@/lib/db/mappers";
import {
  isPrismaUniqueOnField,
  retryCreateAfterIdSequenceBump,
} from "@/lib/db/repositories/prisma-insert-retry";

export type InternalNotificationCreateInput = Omit<NotificacaoInterna, "id">;

function texto(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function notificacaoPersistFields(item: InternalNotificationCreateInput) {
  return {
    chave_idempotencia: item.chaveIdempotencia,
    evento: item.evento,
    destinatario_id: item.destinatarioId,
    titulo: item.titulo,
    descricao: texto(item.descricao),
    entidade_tipo: item.entidadeTipo,
    registro_id: item.registroId,
    unidade_id: item.unidadeId || null,
    condominio_id: item.condominioId,
    criado_em: dateFromIsoDateTime(item.criadoEm) ?? new Date(),
    lida_em: item.lidaEm ? dateFromIsoDateTime(item.lidaEm) : null,
  };
}

function notificacaoToData(item: NotificacaoInterna) {
  return { id: item.id, ...notificacaoPersistFields(item) };
}

function falhaToData(item: NotificacaoFalha) {
  return {
    id: item.id,
    chave_idempotencia: item.chaveIdempotencia,
    evento: item.evento,
    destinatario_id: item.destinatarioId,
    erro: item.erro,
    ocorrido_em: dateFromIsoDateTime(item.ocorridoEm) ?? new Date(),
  };
}

export async function listInternalNotifications(): Promise<NotificacaoInterna[]> {
  const rows = await prisma.notificacao_interna.findMany({ orderBy: { id: "asc" } });
  return rows.map(mapNotificationToNotificacao);
}

export async function listInternalNotificationsByRecipient(recipientId: number): Promise<NotificacaoInterna[]> {
  const rows = await prisma.notificacao_interna.findMany({
    where: { destinatario_id: recipientId },
    orderBy: { id: "desc" },
  });
  return rows.map(mapNotificationToNotificacao);
}

export async function findInternalNotificationById(id: number): Promise<NotificacaoInterna | null> {
  const row = await prisma.notificacao_interna.findUnique({ where: { id } });
  return row ? mapNotificationToNotificacao(row) : null;
}

export async function findInternalNotificationByIdempotencyKey(
  key: string,
): Promise<NotificacaoInterna | null> {
  const row = await prisma.notificacao_interna.findUnique({ where: { chave_idempotencia: key } });
  return row ? mapNotificationToNotificacao(row) : null;
}

export async function createInternalNotification(item: InternalNotificationCreateInput): Promise<NotificacaoInterna> {
  const data = notificacaoPersistFields(item);
  try {
    const row = await retryCreateAfterIdSequenceBump("notificacao_interna", () =>
      prisma.notificacao_interna.create({ data }),
    );
    return mapNotificationToNotificacao(row);
  } catch (error) {
    if (isPrismaUniqueOnField(error, "chave_idempotencia")) {
      const existente = await findInternalNotificationByIdempotencyKey(item.chaveIdempotencia);
      if (existente) return existente;
    }
    throw error;
  }
}

export async function updateInternalNotification(item: NotificacaoInterna): Promise<NotificacaoInterna> {
  const data = notificacaoToData(item);
  const row = await prisma.notificacao_interna.update({
    where: { id: item.id },
    data: { ...data, id: undefined },
  });
  return mapNotificationToNotificacao(row);
}

export async function listNotificationFailures(): Promise<NotificacaoFalha[]> {
  const rows = await prisma.falha_notificacao.findMany({ orderBy: { id: "asc" } });
  return rows.map(mapNotificationFailureToFalha);
}

export async function nextNotificationFailureId(): Promise<number> {
  const agg = await prisma.falha_notificacao.aggregate({ _max: { id: true } });
  return (agg._max.id ?? 0) + 1;
}

export async function prependNotificationFailure(item: NotificacaoFalha): Promise<void> {
  await prisma.falha_notificacao.create({ data: falhaToData(item) });
}