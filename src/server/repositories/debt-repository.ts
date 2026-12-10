import { Debito, SITUACAO_INADIMPLENCIA_ATIVA, agoraIso } from "@/data/catalogo";
import { SITUACAO_OPERACIONAL_EM_ABERTO } from "@/lib/debitos/operational-situation";
import { prisma } from "@/lib/db/prisma";
import {
  dateFromIsoDate,
  dateFromIsoDateTime,
  decimalFromString,
  mapDebtToDebito,
} from "@/lib/db/mappers";
import { retryCreateAfterIdSequenceBump } from "@/lib/db/repositories/prisma-insert-retry";

function texto(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function debitoPersistFields(item: Omit<Debito, "id">) {
  const atualizadoEm = item.atualizadoEm?.trim() ? dateFromIsoDateTime(item.atualizadoEm) : null;
  return {
    condominiumId: item.condominioId,
    unitId: item.unidadeId,
    reference: item.referencia,
    description: texto(item.descricao),
    dueDate: dateFromIsoDate(item.dataVencimento) ?? new Date(),
    amount: decimalFromString(item.valor),
    originalAmount: decimalFromString(item.valorOriginal),
    fine: decimalFromString(item.multa),
    interest: decimalFromString(item.juros),
    correction: decimalFromString(item.correcao),
    fees: decimalFromString(item.honorarios),
    updatedAmount: decimalFromString(item.valorAtualizado),
    status: item.status,
    paymentDate: dateFromIsoDate(item.dataPagamento),
    paidAmount: decimalFromString(item.valorPago),
    origin: texto(item.origem),
    externalId: texto(item.identificadorExterno),
    updatedAt: atualizadoEm,
    valueSource: item.fonteValores === "manual" ? "manual" : "origem",
    delinquencySituation: item.situacaoInadimplencia?.trim() || SITUACAO_INADIMPLENCIA_ATIVA,
    prescriptionUserId: item.usuarioPrescricaoId ?? null,
    prescribedAt: item.prescritoEm?.trim() ? dateFromIsoDateTime(item.prescritoEm) : null,
    prescriptionJustification: texto(item.justificativaPrescricao),
    operationalSituation: item.situacaoOperacional?.trim() || SITUACAO_OPERACIONAL_EM_ABERTO,
    operationalSituationChangedAt: item.situacaoOperacionalAlteradaEm?.trim()
      ? dateFromIsoDateTime(item.situacaoOperacionalAlteradaEm)
      : (dateFromIsoDateTime(agoraIso()) ?? new Date()),
    operationalSituationUserId: item.usuarioSituacaoOperacionalId ?? null,
  };
}

function debitoToData(item: Debito) {
  return { id: item.id, ...debitoPersistFields(item) };
}

export async function listDebts(): Promise<Debito[]> {
  const rows = await prisma.debt.findMany({ orderBy: { id: "asc" } });
  return rows.map(mapDebtToDebito);
}

export async function listDebtsByUnit(unitId: number): Promise<Debito[]> {
  const rows = await prisma.debt.findMany({
    where: { unitId },
    orderBy: { id: "asc" },
  });
  return rows.map(mapDebtToDebito);
}

export async function listDebtsByCondominium(condominiumId: number): Promise<Debito[]> {
  const rows = await prisma.debt.findMany({
    where: { condominiumId },
    orderBy: { id: "asc" },
  });
  return rows.map(mapDebtToDebito);
}

export async function nextDebtId(): Promise<number> {
  const agg = await prisma.debt.aggregate({ _max: { id: true } });
  return (agg._max.id ?? 0) + 1;
}

export async function listDebtsByCondominiumIds(condominiumIds: number[]): Promise<Debito[]> {
  const ids = [...new Set(condominiumIds)].filter((id) => id > 0);
  if (ids.length === 0) return [];
  const rows = await prisma.debt.findMany({
    where: { condominiumId: { in: ids } },
    orderBy: { id: "asc" },
  });
  return rows.map(mapDebtToDebito);
}

export async function findDebtById(id: number): Promise<Debito | null> {
  const row = await prisma.debt.findUnique({ where: { id } });
  return row ? mapDebtToDebito(row) : null;
}

export async function createDebt(item: Omit<Debito, "id">): Promise<Debito> {
  const data = debitoPersistFields(item);
  const row = await retryCreateAfterIdSequenceBump("debt", () => prisma.debt.create({ data }));
  return mapDebtToDebito(row);
}

export async function updateDebt(item: Debito): Promise<Debito> {
  const { id: _id, ...data } = debitoToData(item);
  const row = await prisma.debt.update({
    where: { id: item.id },
    data,
  });
  return mapDebtToDebito(row);
}

export async function deleteDebt(id: number): Promise<void> {
  await prisma.debt.delete({ where: { id } });
}
