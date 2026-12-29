import { agoraIso, type NotificacaoInterna, type PropostaNegociacao } from "@/data/catalogo";
import { findCondominiumById } from "@/lib/db/repositories/condominium-repository";
import {
  createInternalNotification,
  findInternalNotificationByIdempotencyKey,
  nextNotificationFailureId,
  prependNotificationFailure,
} from "@/lib/db/repositories/notification-repository";
import { findUnitById } from "@/lib/db/repositories/unit-repository";
import { dispatchPushForInternalNotification } from "@/lib/notificacoes/push-dispatch";
import {
  destinatarioPodeReceberAlertaNegociacao,
  destinatariosAlertaNegociacao,
} from "@/lib/notificacoes/negotiation-recipients";
import { montarDescricaoPropostaNegociacaoAtualizada } from "@/lib/notificacoes/reminder-descriptions";

async function rotulosUnidade(proposta: PropostaNegociacao) {
  const unidade = await findUnitById(proposta.unidadeId);
  if (!unidade) {
    return { condominioNome: "—", unidadeIdentificacao: "—" };
  }
  const condominio = await findCondominiumById(unidade.condominioId);
  return {
    condominioNome: condominio?.nome ?? "—",
    unidadeIdentificacao: unidade.identificacao,
  };
}

async function persistir(input: Omit<NotificacaoInterna, "id" | "criadoEm" | "lidaEm">) {
  if (!(await destinatarioPodeReceberAlertaNegociacao(input.destinatarioId))) return null;
  const existente = await findInternalNotificationByIdempotencyKey(input.chaveIdempotencia);
  if (existente) return existente;
  try {
    const salvo = await createInternalNotification({
      criadoEm: agoraIso(),
      lidaEm: null,
      ...input,
    });
    void dispatchPushForInternalNotification(salvo);
    return salvo;
  } catch (error) {
    await prependNotificationFailure({
      id: await nextNotificationFailureId(),
      chaveIdempotencia: input.chaveIdempotencia,
      evento: input.evento,
      destinatarioId: input.destinatarioId,
      erro: error instanceof Error ? error.message : "Erro desconhecido ao gravar notificação.",
      ocorridoEm: agoraIso(),
    });
    return null;
  }
}

export type ContextoNotificacaoProposta = "conteudo" | "status";

/** Aviso de alteração na proposta (valores, status, parcelas recalculadas etc.). */
export async function emitirNotificacaoPropostaAtualizada(
  proposta: PropostaNegociacao,
  contexto: ContextoNotificacaoProposta,
  detalhe?: string,
) {
  void proposta;
  void contexto;
  void detalhe;
}