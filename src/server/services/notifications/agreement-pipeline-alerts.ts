import { agoraIso, type Cadastros, type NotificacaoInterna, type PropostaNegociacao } from "@/data/catalogo";
import { loadCadastrosForScope, loadFullOperationalCadastros } from "@/lib/db/cadastros-scope";
import { findCondominiumById } from "@/lib/db/repositories/condominium-repository";
import { listNegotiationProposals } from "@/lib/db/repositories/negotiation-repository";
import {
  createInternalNotification,
  findInternalNotificationByIdempotencyKey,
  prependNotificationFailure,
  nextNotificationFailureId,
} from "@/lib/db/repositories/notification-repository";
import { findUnitById } from "@/lib/db/repositories/unit-repository";
import { listUsers } from "@/lib/db/repositories/identity-repository";
import { temPermissao } from "@/lib/permissions/check";
import { permissoesDoUsuarioId } from "@/lib/permissions/access";
import { dispatchPushForInternalNotification } from "@/lib/notificacoes/push-dispatch";
import { hojeEmFuso } from "@/lib/notificacoes/helpers";
import {
  agreementPipelineStepByKey,
  pendingAgreementPipelineStep,
  type AgreementPipelineStepKey,
} from "@/shared/lib/agreement-pipeline";
import { montarDescricaoEtapaAcordoPendente } from "@/lib/notificacoes/reminder-descriptions";

async function destinatarioPodeReceberAlertaAcordo(userId: number): Promise<boolean> {
  const cadastros = await loadCadastrosForScope();
  const perm = permissoesDoUsuarioId(userId, cadastros);
  if (temPermissao(perm, "negociacoes", "ler")) return true;
  if (temPermissao(perm, "atendimentos", "ler")) return true;
  return temPermissao(perm, "usuarios", "criar");
}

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
  if (!(await destinatarioPodeReceberAlertaAcordo(input.destinatarioId))) return null;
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

function idsAdministracao(cadastros: Cadastros): number[] {
  return cadastros.usuarios
    .filter((item) => item.ativo !== false)
    .filter((item) => temPermissao(permissoesDoUsuarioId(item.id, cadastros), "usuarios", "criar"))
    .map((item) => item.id);
}

export async function destinatariosAlertaEtapaAcordo(proposta: PropostaNegociacao): Promise<number[]> {
  const cadastros = await loadFullOperationalCadastros();
  const candidatos = new Set<number>();
  if (proposta.usuarioId) candidatos.add(proposta.usuarioId);
  if (proposta.advogadoResponsavelId) candidatos.add(proposta.advogadoResponsavelId);

  const usuarios = await listUsers();
  const ativos = new Set(usuarios.filter((item) => item.ativo !== false).map((item) => item.id));
  const elegiveis: number[] = [];
  for (const id of candidatos) {
    if (!ativos.has(id)) continue;
    if (await destinatarioPodeReceberAlertaAcordo(id)) elegiveis.push(id);
  }
  for (const adminId of idsAdministracao(cadastros)) {
    if (ativos.has(adminId) && !elegiveis.includes(adminId)) {
      elegiveis.push(adminId);
    }
  }
  return elegiveis;
}

async function emitirParaDestinatarios(
  proposta: PropostaNegociacao,
  step: AgreementPipelineStepKey,
  evento: "acordo_etapa_pendente" | "acordo_etapa_lembrete",
  chaveSufixo: string,
) {
  const etapa = agreementPipelineStepByKey(step);
  const destinatarios = await destinatariosAlertaEtapaAcordo(proposta);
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
      registroId: proposta.id,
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
