import { prisma } from "@/lib/db/prisma";
import { decimalFromString } from "@/lib/db/mappers";

export type RegistroQuitacaoDebito = {
  debtId: number;
  unitId: number;
  settledAt: string;
  paidAmount: string;
  proposalId?: number | null;
  confirmedByUserId?: number | null;
  unitSituationBefore?: string | null;
  unitSituationAfter?: string | null;
  source: string;
  notes?: string | null;
};

export async function findSettlementByDebtId(debtId: number): Promise<RegistroQuitacaoDebito | null> {
  const row = await prisma.quitacao_debito.findFirst({
    where: { debito_id: debtId },
    orderBy: { quitado_em: "desc" },
  });
  if (!row) return null;
  return {
    debtId: row.debito_id,
    unitId: row.unidade_id,
    settledAt: row.quitado_em.toISOString(),
    paidAmount: row.valor_pago.toFixed(2),
    proposalId: row.proposta_id,
    confirmedByUserId: row.confirmado_por_usuario_id,
    unitSituationBefore: row.situacao_unidade_antes,
    unitSituationAfter: row.situacao_unidade_depois,
    source: row.origem,
    notes: row.observacoes,
  };
}

export async function listSettlementsByUnit(unitId: number): Promise<RegistroQuitacaoDebito[]> {
  const rows = await prisma.quitacao_debito.findMany({
    where: { unidade_id: unitId },
    orderBy: { quitado_em: "asc" },
  });
  return rows.map((row) => ({
    debtId: row.debito_id,
    unitId: row.unidade_id,
    settledAt: row.quitado_em.toISOString(),
    paidAmount: row.valor_pago.toFixed(2),
    proposalId: row.proposta_id,
    confirmedByUserId: row.confirmado_por_usuario_id,
    unitSituationBefore: row.situacao_unidade_antes,
    unitSituationAfter: row.situacao_unidade_depois,
    source: row.origem,
    notes: row.observacoes,
  }));
}

export async function createDebtSettlement(registro: RegistroQuitacaoDebito): Promise<void> {
  await prisma.quitacao_debito.create({
    data: {
      debito_id: registro.debtId,
      unidade_id: registro.unitId,
      quitado_em: new Date(registro.settledAt),
      valor_pago: decimalFromString(registro.paidAmount) ?? 0,
      proposta_id: registro.proposalId ?? null,
      confirmado_por_usuario_id: registro.confirmedByUserId ?? null,
      situacao_unidade_antes: registro.unitSituationBefore ?? null,
      situacao_unidade_depois: registro.unitSituationAfter ?? null,
      origem: registro.source,
      observacoes: registro.notes ?? null,
    },
  });
}