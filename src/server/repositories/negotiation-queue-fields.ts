import { dateFromIsoDateTime } from "@/lib/db/mappers";

export type NegotiationQueueSource = {
  filaNegociacaoEm?: string;
  filaNegociacaoPorId?: number | null;
};

/**
 * Persistência da fila de negociação na proposta.
 * Campos vazios são omitidos no create para não falhar quando o Prisma Client
 * ainda não foi regenerado após migração com `negotiation_queue_*`.
 */
export function negotiationQueueFields(
  item: NegotiationQueueSource,
  options?: { clearWhenEmpty?: boolean },
): {
  fila_negociacao_em?: Date | null;
  fila_negociacao_por_usuario_id?: number | null;
} {
  const result: {
    fila_negociacao_em?: Date | null;
    fila_negociacao_por_usuario_id?: number | null;
  } = {};

  const em = item.filaNegociacaoEm?.trim() ?? "";
  if (em) {
    const parsed = dateFromIsoDateTime(em);
    if (parsed) result.fila_negociacao_em = parsed;
  } else if (options?.clearWhenEmpty) {
    result.fila_negociacao_em = null;
  }

  if (item.filaNegociacaoPorId != null) {
    result.fila_negociacao_por_usuario_id = item.filaNegociacaoPorId;
  } else if (options?.clearWhenEmpty) {
    result.fila_negociacao_por_usuario_id = null;
  }

  return result;
}