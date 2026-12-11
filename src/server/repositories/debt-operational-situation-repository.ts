import { Debito, agoraIso } from "@/data/catalogo";
import { prisma } from "@/lib/db/prisma";
import { mapDebtToDebito } from "@/lib/db/mappers";
import type { SituacaoOperacionalDebito } from "@/lib/debitos/operational-situation";

export type AlteracaoSituacaoOperacionalRegistro = {
  debtId: number;
  previousSituation: string | null;
  newSituation: string;
  userId: number | null;
  changedAt: string;
  notes?: string;
};

export async function recordDebtOperationalSituationChange(
  input: AlteracaoSituacaoOperacionalRegistro,
): Promise<void> {
  await prisma.debito_hist_situacao.create({
    data: {
      debito_id: input.debtId,
      situacao_anterior: input.previousSituation,
      situacao_nova: input.newSituation,
      usuario_id: input.userId,
      alterado_em: input.changedAt ? new Date(input.changedAt) : new Date(),
      observacoes: input.notes?.trim() || null,
    },
  });
}

export async function applyDebtOperationalSituation(
  debtId: number,
  nova: SituacaoOperacionalDebito,
  userId: number | null,
  alteradoEm = agoraIso(),
): Promise<Debito> {
  const row = await prisma.debito.update({
    where: { id: debtId },
    data: {
      situacao_operacional: nova,
      situacao_operacional_alterada_em: new Date(alteradoEm),
      usuario_situacao_operacional_id: userId,
    },
  });
  return mapDebtToDebito(row);
}

export async function listDebtOperationalSituationChanges(debtId: number) {
  const rows = await prisma.debito_hist_situacao.findMany({
    where: { debito_id: debtId },
    orderBy: { alterado_em: "asc" },
  });
  return rows.map((row) => ({
    id: row.id,
    debtId: row.debito_id,
    situacaoAnterior: row.situacao_anterior,
    situacaoNova: row.situacao_nova,
    usuarioId: row.usuario_id,
    alteradoEm: row.alterado_em.toISOString(),
    observacoes: row.observacoes ?? "",
  }));
}

export async function listDebtOperationalSituationChangesByDebtIds(debtIds: number[]) {
  if (debtIds.length === 0) return [];
  const rows = await prisma.debito_hist_situacao.findMany({
    where: { debito_id: { in: debtIds } },
    orderBy: { alterado_em: "asc" },
  });
  return rows.map((row) => ({
    id: row.id,
    debtId: row.debito_id,
    situacaoAnterior: row.situacao_anterior,
    situacaoNova: row.situacao_nova,
    usuarioId: row.usuario_id,
    alteradoEm: row.alterado_em.toISOString(),
    observacoes: row.observacoes ?? "",
  }));
}