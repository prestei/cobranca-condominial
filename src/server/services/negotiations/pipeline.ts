import { agoraIso, type PropostaNegociacao } from "@/data/catalogo";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import {
  findNegotiationProposalById,
  updateNegotiationProposal,
} from "@/lib/db/repositories/negotiation-repository";
import { temPermissao } from "@/lib/permissions/check";
import { resolverPermissoesUsuario } from "@/lib/permissions/access";
import { emitirNotificacaoEtapaAcordoPendente } from "@/lib/notificacoes/agreement-pipeline-alerts";
import {
  agreementPipelineStepByKey,
  applyAgreementPipelineCompletion,
  isAgreementPipelineManualStep,
  pendingAgreementPipelineStep,
  type AgreementPipelineManualStepKey,
} from "@/shared/lib/agreement-pipeline";
import { PropostaNegociacaoServiceError, assertLeituraProposta } from "@/lib/negociacoes/service";

export function podeOperarEtapaAcordo(permissoes: Awaited<ReturnType<typeof resolverPermissoesUsuario>>) {
  return (
    temPermissao(permissoes, "atendimentos", "criar") ||
    temPermissao(permissoes, "negociacoes", "criar") ||
    temPermissao(permissoes, "negociacoes", "editar")
  );
}

export async function completarEtapaAcordo(
  userId: number,
  propostaId: number,
  stepRaw: string,
  meta?: { ip?: string; userAgent?: string },
): Promise<PropostaNegociacao> {
  const perm = await resolverPermissoesUsuario(userId);
  if (!podeOperarEtapaAcordo(perm)) {
    throw new PropostaNegociacaoServiceError("Sem permissão para registrar etapas do acordo.", 403);
  }
  if (!isAgreementPipelineManualStep(stepRaw)) {
    throw new PropostaNegociacaoServiceError("Etapa inválida.", 400);
  }
  const step: AgreementPipelineManualStepKey = stepRaw;

  const anterior = await findNegotiationProposalById(propostaId);
  if (!anterior) {
    throw new PropostaNegociacaoServiceError("Proposta não encontrada.", 404);
  }
  await assertLeituraProposta(userId, anterior);

  if (anterior.status !== "Aceita") {
    throw new PropostaNegociacaoServiceError(
      "Só é possível avançar etapas depois de confirmar o acordo.",
      409,
    );
  }

  const pendente = pendingAgreementPipelineStep(anterior);
  if (pendente !== step) {
    throw new PropostaNegociacaoServiceError(
      pendente
        ? `A etapa atual pendente é «${agreementPipelineStepByKey(pendente).label}». Conclua as etapas na ordem.`
        : "Todas as etapas deste acordo já foram concluídas.",
      409,
    );
  }

  const agora = agoraIso();
  const atualizado = applyAgreementPipelineCompletion(anterior, step, agora, userId);
  const salvo = await updateNegotiationProposal(atualizado);

  await writeAuditLog({
    entity: "negotiation_proposal",
    recordId: String(salvo.id),
    action: "UPDATE",
    previousData: JSON.stringify({ etapa: step, concluida: false }),
    newData: JSON.stringify({ etapa: step, concluidaEm: agora, concluidaPorId: userId }),
    changedFields: `agreement_pipeline.${step}`,
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  await emitirNotificacaoEtapaAcordoPendente(salvo);
  return salvo;
}
