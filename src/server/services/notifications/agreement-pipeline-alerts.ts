import { agoraIso, type NotificacaoInterna, type PropostaNegociacao } from "@/data/catalogo";
import { listNegotiationProposals } from "@/lib/db/repositories/negotiation-repository";
import {
  createInternalNotification,
  findInternalNotificationByIdempotencyKey,
  prependNotificationFailure,
  nextNotificationFailureId,
} from "@/lib/db/repositories/notification-repository";
import { findCondominiumById } from "@/lib/db/repositories/condominium-repository";
import { findUnitById } from "@/lib/db/repositories/unit-repository";
import { dispatchPushForInternalNotification } from "@/lib/notificacoes/push-dispatch";
import { hojeEmFuso } from "@/lib/notificacoes/helpers";
import {
  destinatarioPodeReceberAlertaNegociacao,
  destinatariosAlertaNegociacao,
} from "@/lib/notificacoes/negotiation-recipients";
import {
  agreementPipelineStepByKey,
  pendingAgreementPipelineStep,
  type AgreementPipelineStepKey,
} from "@/shared/lib/agreement-pipeline";
import { montarDescricaoEtapaAcordoPendente } from "@/lib/notificacoes/reminder-descriptions";

/** @deprecated Use destinatariosAlertaNegociacao */
export const destinatariosAlertaEtapaAcordo = destinatariosAlertaNegociacao;

async function rotulosUnidadeAcordo(unidadeId: number) {
  const unidade = await findUnitById(unidadeId);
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

async function emitirParaDestinatarios(
  proposta: PropostaNegociacao,
  step: AgreementPipelineStepKey,
  evento: "acordo_etapa_pendente" | "acordo_etapa_lembrete",
  chaveSufixo: string,
) {
  const etapa = agreementPipelineStepByKey(step);
  const destinatarios = await destinatariosAlertaNegociacao(proposta);
  const rotulos = await rotulosUnidadeAcordo(proposta.unidadeId);
  const lembrete = evento === "acordo_etapa_lembrete";
  const titulo = lembrete
    ? `Lembrete: ${etapa.label} · ${rotulos.unidadeIdentificacao}`
    : `Etapa pendente: ${etapa.label} · ${rotulos.unidadeIdentificacao}`;
  const descricao = montarDescricaoEtapaAcordoPendente(rotulos, etapa.label, etapa.description, { lembrete });

  for (const destinatarioId of destinatarios) {
    await persistir({
      chaveIdempotencia: `${evento}:${proposta.id}:${step}:${destinatarioId}:${chaveSufixo}`,
      evento,
      destinatarioId,
      titulo,
      descricao,
      entidadeTipo: "negotiation_proposal",
      registroId: String(proposta.id),
      unidadeId: proposta.unidadeId,
      condominioId: proposta.condominioId,
    });
  }
}

/** Aviso imediato da etapa atual (idempotente por proposta + etapa + destinatário). */
export async function emitirNotificacaoEtapaAcordoPendente(proposta: PropostaNegociacao) {
  const step = pendingAgreementPipelineStep(proposta);
  if (!step) return;
  await emitirParaDestinatarios(proposta, step, "acordo_etapa_pendente", "v1");
}

/** Varre acordos em aberto e reemite aviso da etapa pendente, com lembrete diário. */
export async function processarAlertasEtapasAcordo() {
  const propostas = await listNegotiationProposals();
  const hoje = hojeEmFuso();
  for (const proposta of propostas) {
    const step = pendingAgreementPipelineStep(proposta);
    if (!step) continue;
    await emitirParaDestinatarios(proposta, step, "acordo_etapa_pendente", "v1");
    await emitirParaDestinatarios(proposta, step, "acordo_etapa_lembrete", hoje);
  }
}