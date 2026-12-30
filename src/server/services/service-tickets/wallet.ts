import { agoraIso, type AtribuicaoCobranca, type PropostaNegociacao } from "@/data/catalogo";
import { codigoReDoUsuario, identificadorColaboradorPorId } from "@/lib/colaboradores/re";
import { loadCadastrosForScope } from "@/lib/db/cadastros-scope";
import { permissoesDoUsuarioId } from "@/lib/permissions/access";
import { usuarioRestritoCarteiraVigente } from "@/lib/permissions/check";
import {
  createCollectionAssignment,
  findOpenAssignmentByUnit,
  nextCollectionAssignmentId,
  updateCollectionAssignment,
} from "@/lib/db/repositories/collection-repository";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import { invalidateServiceContextCache } from "@/lib/db/service-context";

/**
 * Quando a cobrança ainda não tem RE, o atendente que inicia o caso manualmente
 * passa a ser o responsável vigente (início de atendimento na fila).
 */
export async function assumirCarteiraCobrancaSeSemResponsavel(
  userId: number,
  unidadeId: number,
  meta?: { ip?: string; userAgent?: string },
): Promise<AtribuicaoCobranca | null> {
  const cadastros = await loadCadastrosForScope();
  const perm = permissoesDoUsuarioId(userId, cadastros);
  if (!usuarioRestritoCarteiraVigente(perm)) return null;

  const usuario = cadastros.usuarios.find((item) => item.id === userId);
  if (!usuario) return null;

  const vigente = await findOpenAssignmentByUnit(unidadeId);
  if (vigente) {
    if (vigente.atendenteId === userId) return vigente;
    return null;
  }

  const agora = agoraIso();
  const novo: AtribuicaoCobranca = {
    id: await nextCollectionAssignmentId(),
    unidadeId,
    atendenteId: userId,
    atribuidoPorId: userId,
    atribuidoEm: agora,
    encerradoEm: null,
    motivo: "Início manual de atendimento",
    anteriorAtendenteId: null,
  };
  await createCollectionAssignment(novo);
  await writeAuditLog({
    entity: "collection_assignment",
    recordId: String(novo.id),
    action: "INSERT",
    previousData: "",
    newData: identificadorColaboradorPorId(userId, cadastros),
    changedFields: "atendente_id, motivo",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  invalidateServiceContextCache();
  return novo;
}

/** Encerra `collection_assignment` vigente da unidade (auditoria + invalidação de cache). */
export async function encerrarCarteiraVigente(
  userId: number,
  unidadeId: number,
  motivo: string,
  meta?: { ip?: string; userAgent?: string },
): Promise<AtribuicaoCobranca | null> {
  const vigente = await findOpenAssignmentByUnit(unidadeId);
  if (!vigente) return null;
  const agora = agoraIso();
  const fechado = { ...vigente, encerradoEm: agora, motivo: motivo.trim() || vigente.motivo };
  await updateCollectionAssignment(fechado);
  const cadastros = await loadCadastrosForScope();
  const atendenteAnterior = cadastros.usuarios.find((item) => item.id === vigente.atendenteId);
  await writeAuditLog({
    entity: "collection_assignment",
    recordId: String(vigente.id),
    action: "UPDATE",
    previousData: atendenteAnterior ? codigoReDoUsuario(atendenteAnterior) ?? "" : "",
    newData: "",
    changedFields: "encerrado_em, motivo",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  invalidateServiceContextCache();
  return fechado;
}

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
