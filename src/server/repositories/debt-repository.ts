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
    condominio_id: item.condominioId,
    unidade_id: item.unidadeId,
    referencia: item.referencia,
    descricao: texto(item.descricao),
    data_vencimento: dateFromIsoDate(item.dataVencimento) ?? new Date(),
    valor: decimalFromString(item.valor),
    valor_original: decimalFromString(item.valorOriginal),
    multa: decimalFromString(item.multa),
    juros: decimalFromString(item.juros),
    correcao: decimalFromString(item.correcao),
    honorarios: decimalFromString(item.honorarios),
    valor_atualizado: decimalFromString(item.valorAtualizado),
    situacao: item.status,
    data_pagamento: dateFromIsoDate(item.dataPagamento),
    valor_pago: decimalFromString(item.valorPago),
    origem: texto(item.origem),
    identificador_externo: texto(item.identificadorExterno),
    atualizado_em: atualizadoEm,
    fonte_valores: item.fonteValores === "manual" ? "manual" : "origem",
    situacao_inadimplencia: item.situacaoInadimplencia?.trim() || SITUACAO_INADIMPLENCIA_ATIVA,
    usuario_prescricao_id: item.usuarioPrescricaoId ?? null,
    prescrito_em: item.prescritoEm?.trim() ? dateFromIsoDateTime(item.prescritoEm) : null,
    justificativa_prescricao: texto(item.justificativaPrescricao),
    situacao_operacional: item.situacaoOperacional?.trim() || SITUACAO_OPERACIONAL_EM_ABERTO,
    situacao_operacional_alterada_em: item.situacaoOperacionalAlteradaEm?.trim()
      ? dateFromIsoDateTime(item.situacaoOperacionalAlteradaEm)
      : (dateFromIsoDateTime(agoraIso()) ?? new Date()),
    usuario_situacao_operacional_id: item.usuarioSituacaoOperacionalId ?? null,
  };
}

function debitoToData(item: Debito) {
  return { id: item.id, ...debitoPersistFields(item) };
}

export async function listDebts(): Promise<Debito[]> {
  const rows = await prisma.debito.findMany({ orderBy: { id: "asc" } });
  return rows.map(mapDebtToDebito);
}

export async function listDebtsByUnit(unitId: number): Promise<Debito[]> {
  const rows = await prisma.debito.findMany({
    where: { unidade_id: unitId },
    orderBy: { id: "asc" },
  });
  return rows.map(mapDebtToDebito);
}

export async function listDebtsByCondominium(condominiumId: number): Promise<Debito[]> {
  const rows = await prisma.debito.findMany({
    where: { condominio_id: condominiumId },
    orderBy: { id: "asc" },
  });
  return rows.map(mapDebtToDebito);
}

export async function nextDebtId(): Promise<number> {
  const agg = await prisma.debito.aggregate({ _max: { id: true } });
  return (agg._max.id ?? 0) + 1;
}

export async function listDebtsByCondominiumIds(condominiumIds: number[]): Promise<Debito[]> {
  const ids = [...new Set(condominiumIds)].filter((id) => id > 0);
  if (ids.length === 0) return [];
  const rows = await prisma.debito.findMany({
    where: { condominio_id: { in: ids } },
    orderBy: { id: "asc" },
  });
  return rows.map(mapDebtToDebito);
}

export async function findDebtById(id: number): Promise<Debito | null> {
  const row = await prisma.debito.findUnique({ where: { id } });
  return row ? mapDebtToDebito(row) : null;
}

export async function createDebt(item: Omit<Debito, "id">): Promise<Debito> {
  const data = debitoPersistFields(item);
  const row = await retryCreateAfterIdSequenceBump("debito", () => prisma.debito.create({ data }));
  return mapDebtToDebito(row);
}

export async function updateDebt(item: Debito): Promise<Debito> {
  const { id: _id, ...data } = debitoToData(item);
  const row = await prisma.debito.update({
    where: { id: item.id },
    data,
  });
  return mapDebtToDebito(row);
}

export async function deleteDebt(id: number): Promise<void> {
  await prisma.debito.delete({ where: { id } });
}
