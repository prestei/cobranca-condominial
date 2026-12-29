import { Auditoria } from "@/data/catalogo";
import { mapAuditToAuditoria } from "@/lib/db/mappers";
import { bumpPgAutoIncrementSequence } from "@/lib/db/pg-sequence";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@prisma/client";

export type AuditWriteInput = {
  entity: string;
  recordId: string;
  action: string;
  previousData?: string;
  newData?: string;
  changedFields?: string;
  userId?: number | null;
  ip?: string;
  userAgent?: string;
};

function auditLogCreateData(input: AuditWriteInput) {
  return {
    usuario_id: input.userId ?? null,
    entidade: input.entity,
    registro_id: input.recordId || null,
    acao: input.action,
    dados_anteriores: input.previousData?.trim() || null,
    dados_novos: input.newData?.trim() || null,
    campos_alterados: input.changedFields?.trim() || null,
    ip: input.ip?.trim() || null,
    agente_usuario: input.userAgent?.trim() || null,
    data_hora: new Date(),
  };
}

function isAuditLogIdUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    Array.isArray(error.meta?.target) &&
    (error.meta.target as string[]).includes("id")
  );
}

function isAuditLogIdNullViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.message.includes("Null constraint violation") &&
    error.message.includes("`id`")
  );
}

function shouldRetryAuditLogInsert(error: unknown): boolean {
  return isAuditLogIdUniqueViolation(error) || isAuditLogIdNullViolation(error);
}

/** Grava auditoria direto no PostgreSQL via Prisma. */
export async function writeAuditLog(input: AuditWriteInput): Promise<void> {
  const data = auditLogCreateData(input);
  try {
    await prisma.log_auditoria.create({ data });
  } catch (error) {
    if (!shouldRetryAuditLogInsert(error)) throw error;
    await bumpPgAutoIncrementSequence(prisma, "log_auditoria");
    await prisma.log_auditoria.create({ data });
  }
}

export type AuditListFilters = {
  entidade?: string;
  acao?: string;
  userId?: number;
};

/** Auditoria vinculada a uma unidade (histórico T12) — sem varrer o log global. */
export async function listAuditLogsForUnitHistory(
  unidadeId: number,
  opcoes: {
    atendimentoIds: string[];
    propostaIds: string[];
    encaminhamentoIds: string[];
  },
): Promise<Auditoria[]> {
  if (!Number.isFinite(unidadeId) || unidadeId <= 0) return [];
  const or: Prisma.log_auditoriaWhereInput[] = [
    { entidade: "unit", registro_id: String(unidadeId) },
  ];
  const atendimentos = [...new Set(opcoes.atendimentoIds.filter(Boolean))];
  if (atendimentos.length > 0) {
    or.push({ entidade: "service_ticket", registro_id: { in: atendimentos } });
  }
  const propostas = [...new Set(opcoes.propostaIds.filter(Boolean))];
  if (propostas.length > 0) {
    or.push({ entidade: "negotiation_proposal", registro_id: { in: propostas } });
  }
  const encaminhamentos = [...new Set(opcoes.encaminhamentoIds.filter(Boolean))];
  if (encaminhamentos.length > 0) {
    or.push({ entidade: "legal_case_referral", registro_id: { in: encaminhamentos } });
  }
  const rows = await prisma.log_auditoria.findMany({
    where: { acao: "UPDATE", OR: or },
    orderBy: { data_hora: "desc" },
  });
  return rows.map(mapAuditToAuditoria);
}

/** Lista registros de auditoria para consulta administrativa. */
export async function listAuditLogs(filters: AuditListFilters = {}): Promise<Auditoria[]> {
  const where: Prisma.log_auditoriaWhereInput = {};
  const entidade = filters.entidade?.trim();
  const acao = filters.acao?.trim();
  if (entidade && entidade !== "todas") {
    where.entidade = entidade;
  }
  if (acao && acao !== "todas") {
    where.acao = acao;
  }
  if (filters.userId !== undefined && Number.isFinite(filters.userId)) {
    where.usuario_id = filters.userId;
  }
  const rows = await prisma.log_auditoria.findMany({
    where,
    orderBy: { data_hora: "desc" },
  });
  return rows.map(mapAuditToAuditoria);
}
