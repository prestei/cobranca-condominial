import type { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/db/prisma";
import { decimalFromString } from "@/lib/db/mappers";

function money(value: Decimal | null | undefined): string {
  if (value === null || value === undefined) return "";
  return value.toFixed(2);
}

export type VinculoNegociacaoDebito = {
  id: number;
  proposalId: number;
  debtId: number;
  valorOriginalRegistrado: string;
  valorNegociadoAlocado: string;
  descontoConcedido: string;
  valorPagoConfirmado: string;
  saldoRestante: string;
  formalizadoEm: string;
  formalizadoPorId: number | null;
};

function mapLink(row: {
  id: number;
  proposta_id: number;
  debito_id: number;
  valor_original_registrado: Decimal | null;
  valor_negociado_alocado: Decimal | null;
  desconto_concedido: Decimal | null;
  valor_pago_confirmado: Decimal;
  saldo_restante: Decimal | null;
  formalizado_em: Date | null;
  formalizado_por_id: number | null;
}): VinculoNegociacaoDebito {
  return {
    id: row.id,
    proposalId: row.proposta_id,
    debtId: row.debito_id,
    valorOriginalRegistrado: money(row.valor_original_registrado),
    valorNegociadoAlocado: money(row.valor_negociado_alocado),
    descontoConcedido: money(row.desconto_concedido),
    valorPagoConfirmado: money(row.valor_pago_confirmado) || "0.00",
    saldoRestante: money(row.saldo_restante),
    formalizadoEm: row.formalizado_em ? row.formalizado_em.toISOString() : "",
    formalizadoPorId: row.formalizado_por_id,
  };
}

export async function listProposalDebtLinksByProposal(proposalId: number): Promise<VinculoNegociacaoDebito[]> {
  const rows = await prisma.proposta_negociacao_debito.findMany({
    where: { proposta_id: proposalId },
    orderBy: { debito_id: "asc" },
  });
  return rows.map(mapLink);
}

export async function listFormalizedProposalDebtLinksByDebtIds(debtIds: number[]): Promise<VinculoNegociacaoDebito[]> {
  if (debtIds.length === 0) return [];
  const rows = await prisma.proposta_negociacao_debito.findMany({
    where: {
      debito_id: { in: debtIds },
      formalizado_em: { not: null },
    },
    orderBy: [{ formalizado_em: "desc" }, { id: "desc" }],
  });
  return rows.map(mapLink);
}

export async function listFormalizedProposalDebtLinksByCondominiumIds(
  condominiumIds: number[],
): Promise<VinculoNegociacaoDebito[]> {
  const ids = [...new Set(condominiumIds)].filter((id) => id > 0);
  if (ids.length === 0) return [];
  const rows = await prisma.proposta_negociacao_debito.findMany({
    where: {
      formalizado_em: { not: null },
      debito: { condominio_id: { in: ids } },
    },
    orderBy: [{ formalizado_em: "desc" }, { id: "desc" }],
  });
  return rows.map(mapLink);
}

export async function updateProposalDebtFinancial(
  linkId: number,
  data: {
    valorOriginalRegistrado: string;
    valorNegociadoAlocado: string;
    descontoConcedido: string;
    valorPagoConfirmado: string;
    saldoRestante: string;
    formalizadoEm: string;
    formalizadoPorId: number | null;
  },
): Promise<VinculoNegociacaoDebito> {
  const row = await prisma.proposta_negociacao_debito.update({
    where: { id: linkId },
    data: {
      valor_original_registrado: decimalFromString(data.valorOriginalRegistrado),
      valor_negociado_alocado: decimalFromString(data.valorNegociadoAlocado),
      desconto_concedido: decimalFromString(data.descontoConcedido),
      valor_pago_confirmado: decimalFromString(data.valorPagoConfirmado) ?? 0,
      saldo_restante: decimalFromString(data.saldoRestante),
      formalizado_em: data.formalizadoEm ? new Date(data.formalizadoEm) : null,
      formalizado_por_id: data.formalizadoPorId,
    },
  });
  return mapLink(row);
}

export async function recordProposalDebtFinancialChange(input: {
  linkId: number;
  debtId: number;
  proposalId: number;
  fieldName: string;
  previousValue: string;
  newValue: string;
  userId?: number | null;
  notes?: string;
}): Promise<void> {
  await prisma.proposta_debito_hist_fin.create({
    data: {
      vinculo_id: input.linkId,
      debito_id: input.debtId,
      proposta_id: input.proposalId,
      campo: input.fieldName,
      valor_anterior: input.previousValue,
      valor_novo: input.newValue,
      usuario_id: input.userId ?? null,
      observacoes: input.notes?.trim() || null,
    },
  });
}

export async function debtIdsComNegociacaoFormalizadaAtiva(): Promise<Set<number>> {
  const rows = await prisma.proposta_negociacao_debito.findMany({
    where: { formalizado_em: { not: null } },
    select: { debito_id: true, proposta: { select: { situacao: true } } },
  });
  const ids = new Set<number>();
  for (const row of rows) {
    if (row.proposta.situacao === "Aceita") ids.add(row.debito_id);
  }
  return ids;
}