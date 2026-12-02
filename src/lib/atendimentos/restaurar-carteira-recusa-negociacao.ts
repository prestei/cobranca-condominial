import { agoraIso, type AtribuicaoCobranca, type PropostaNegociacao } from "@/data/catalogo";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import {
  createCollectionAssignment,
  findOpenAssignmentByUnit,
  nextCollectionAssignmentId,
} from "@/lib/db/repositories/collection-repository";
import { invalidateServiceContextCache } from "@/lib/db/service-context";
import { codigoReDoUsuario } from "@/lib/colaboradores/re-server";
import { loadCadastrosForScope } from "@/lib/db/cadastros-scope";

/** Reabre a carteira do autor da proposta quando a negociação é recusada e não há atribuição vigente. */
export async function restaurarCarteiraAposRecusaNegociacao(
  userId: number,
  proposta: PropostaNegociacao,
  meta?: { ip?: string; userAgent?: string },
): Promise<AtribuicaoCobranca | null> {
  const vigente = await findOpenAssignmentByUnit(proposta.unidadeId);
  if (vigente) return vigente;

  const atendenteId = proposta.usuarioId;
  if (!Number.isFinite(atendenteId) || atendenteId <= 0) return null;

  const agora = agoraIso();
  const novo: AtribuicaoCobranca = {
    id: await nextCollectionAssignmentId(),
    unidadeId: proposta.unidadeId,
    atendenteId,
    atribuidoPorId: userId,
    atribuidoEm: agora,
    encerradoEm: null,
    motivo: `Retorno à carteira após proposta recusada (${proposta.id})`,
    anteriorAtendenteId: null,
  };
  await createCollectionAssignment(novo);

  const cadastros = await loadCadastrosForScope();
  const atendente = cadastros.usuarios.find((item) => item.id === atendenteId);
  await writeAuditLog({
    entity: "collection_assignment",
    recordId: String(novo.id),
    action: "INSERT",
    previousData: "",
    newData: atendente ? codigoReDoUsuario(atendente) ?? "" : "",
    changedFields: "atendente_id, motivo",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  invalidateServiceContextCache();
  return novo;
}