import type { Prisma } from "@prisma/client";
import { PagamentoAcordo, ParcelaAcordo, PropostaNegociacao } from "@/data/catalogo";
import { prisma } from "@/lib/db/prisma";
import {
  dateFromIsoDate,
  dateFromIsoDateTime,
  decimalFromString,
  mapInstallmentToParcela,
  mapPaymentToPagamento,
  mapProposalToProposta,
} from "@/lib/db/mappers";
import { negotiationQueueFields } from "@/lib/db/negotiation-queue-fields";

function texto(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function propostaToData(item: PropostaNegociacao, options?: { clearQueueWhenEmpty?: boolean }) {
  return {
    id: item.id,
    condominiumId: item.condominioId,
    unitId: item.unidadeId,
    userId: item.usuarioId,
    createdAt: dateFromIsoDateTime(item.criadoEm) ?? new Date(),
    status: item.status,
    proposedAmount: decimalFromString(item.valorProposto) ?? 0,
    downPaymentAmount: decimalFromString(item.valorEntrada ?? "0") ?? 0,
    notes: texto(item.observacoes),
    debtIdsJson: JSON.stringify(item.debitoIds ?? []),
    agreementConfirmedAt: item.acordoConfirmadoEm ? dateFromIsoDateTime(item.acordoConfirmadoEm) : null,
    agreementConfirmedById: item.acordoConfirmadoPorId,
    approvedTerms: texto(item.termosAprovados),
    responsibleLawyerUserId: item.advogadoResponsavelId,
    originalDebtAmount: item.valorDividaOriginal ? decimalFromString(item.valorDividaOriginal) : null,
    updatedDebtAmount: item.valorDividaAtualizada ? decimalFromString(item.valorDividaAtualizada) : null,
    installmentCount: item.quantidadeParcelas,
    valuesDefinedByUserId: item.valoresDefinidosPorId,
    valuesApprovedByUserId: item.valoresAprovadosPorId,
    ...negotiationQueueFields(item, { clearWhenEmpty: options?.clearQueueWhenEmpty }),
    legalAssumptionAt: item.assuncaoJuridicaEm?.trim()
      ? dateFromIsoDateTime(item.assuncaoJuridicaEm)
      : null,
    legalAssumptionByUserId: item.assuncaoJuridicaPorId,
    legalAssumptionReferralId: item.encaminhamentoJuridicoAssuncaoId?.trim() || null,
    documentsSentAt: item.documentsSentAt?.trim() ? dateFromIsoDateTime(item.documentsSentAt) : null,
    documentsSentByUserId: item.documentsSentById,
    confirmationAt: item.confirmationAt?.trim() ? dateFromIsoDateTime(item.confirmationAt) : null,
    confirmationByUserId: item.confirmationById,
    condoBoletosSentAt: item.condoBoletosSentAt?.trim()
      ? dateFromIsoDateTime(item.condoBoletosSentAt)
      : null,
    condoBoletosSentByUserId: item.condoBoletosSentById,
    forwardedAt: item.forwardedAt?.trim() ? dateFromIsoDateTime(item.forwardedAt) : null,
    forwardedByUserId: item.forwardedById,
    homologatedAt: item.homologatedAt?.trim() ? dateFromIsoDateTime(item.homologatedAt) : null,
    homologatedByUserId: item.homologatedById,
    minutaGoogleDocumentId: item.minutaGoogleDocumentId?.trim() || null,
    minutaGoogleDocumentAt: item.minutaGoogleDocumentEm?.trim()
      ? dateFromIsoDateTime(item.minutaGoogleDocumentEm)
      : null,
  };
}

async function syncProposalDebts(proposalId: string, debitoIds: number[]) {
  const existentes = await prisma.negotiationProposalDebt.findMany({ where: { proposalId } });
  const idsNovos = new Set(debitoIds);
  const remover = existentes.filter((item) => !idsNovos.has(item.debtId));
  if (remover.length > 0) {
    await prisma.negotiationProposalDebt.deleteMany({
      where: { id: { in: remover.map((item) => item.id) } },
    });
  }
  const idsExistentes = new Set(existentes.map((item) => item.debtId));
  for (const debtId of debitoIds) {
    if (idsExistentes.has(debtId)) continue;
    await prisma.negotiationProposalDebt.create({
      data: { proposalId, debtId },
    });
  }
}

export async function listNegotiationProposals(): Promise<PropostaNegociacao[]> {
  const rows = await prisma.negotiationProposal.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return rows.map(mapProposalToProposta);
}

export async function findNegotiationProposalById(id: string): Promise<PropostaNegociacao | null> {
  const row = await prisma.negotiationProposal.findUnique({ where: { id } });
  return row ? mapProposalToProposta(row) : null;
}

export async function listNegotiationProposalsByIds(ids: string[]): Promise<PropostaNegociacao[]> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) return [];
  const rows = await prisma.negotiationProposal.findMany({
    where: { id: { in: unique } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return rows.map(mapProposalToProposta);
}

export async function createNegotiationProposal(item: PropostaNegociacao): Promise<PropostaNegociacao> {
  const row = await prisma.negotiationProposal.create({ data: propostaToData(item) });
  await syncProposalDebts(item.id, item.debitoIds ?? []);
  return mapProposalToProposta(row);
}

function propostaToUpdateData(item: PropostaNegociacao, options?: { clearQueueWhenEmpty?: boolean }) {
  const full = propostaToData(item, options);
  const {
    id: _id,
    condominiumId: _condominiumId,
    unitId: _unitId,
    userId: _userId,
    createdAt: _createdAt,
    ...updateData
  } = full;
  return updateData;
}

export async function updateNegotiationProposal(item: PropostaNegociacao): Promise<PropostaNegociacao> {
  const row = await prisma.negotiationProposal.update({
    where: { id: item.id },
    data: propostaToUpdateData(item, { clearQueueWhenEmpty: true }),
  });
  await syncProposalDebts(item.id, item.debitoIds ?? []);
  return mapProposalToProposta(row);
}

/** Grava assunção jurídica sem reenviar FKs da proposta (evita conflito UpdateInput vs Unchecked no Prisma 6). */
export async function registrarAssuncaoJuridicaProposta(
  propostaId: string,
  payload: {
    assuncaoEm: string;
    advogadoUserId: number;
    encaminhamentoId: string;
    definirAdvogadoResponsavelSeVazio?: boolean;
  },
): Promise<PropostaNegociacao> {
  const data: Prisma.NegotiationProposalUpdateInput = {
    legalAssumptionAt: dateFromIsoDateTime(payload.assuncaoEm) ?? new Date(),
    legalAssumptionBy: { connect: { id: payload.advogadoUserId } },
    legalAssumptionReferral: { connect: { id: payload.encaminhamentoId } },
  };
  if (payload.definirAdvogadoResponsavelSeVazio) {
    data.responsibleLawyer = { connect: { id: payload.advogadoUserId } };
  }
  const row = await prisma.negotiationProposal.update({ where: { id: propostaId }, data });
  return mapProposalToProposta(row);
}

function parcelaToData(item: ParcelaAcordo) {
  return {
    id: item.id,
    proposalId: item.propostaId,
    condominiumId: item.condominioId,
    unitId: item.unidadeId,
    number: item.numero,
    plannedAmount: decimalFromString(item.valorPrevisto) ?? 0,
    dueDate: dateFromIsoDate(item.vencimentoEm) ?? new Date(),
    createdAt: dateFromIsoDateTime(item.criadoEm) ?? new Date(),
    createdById: item.criadoPorId,
    cancelledAt: item.canceladoEm ? dateFromIsoDateTime(item.canceladoEm) : null,
  };
}

export async function listAgreementInstallments(): Promise<ParcelaAcordo[]> {
  const rows = await prisma.agreementInstallment.findMany({
    orderBy: [{ proposalId: "asc" }, { number: "asc" }],
  });
  return rows.map(mapInstallmentToParcela);
}

export async function listAgreementInstallmentsByProposal(proposalId: string): Promise<ParcelaAcordo[]> {
  const rows = await prisma.agreementInstallment.findMany({
    where: { proposalId },
    orderBy: { number: "asc" },
  });
  return rows.map(mapInstallmentToParcela);
}

export async function createAgreementInstallment(item: ParcelaAcordo): Promise<ParcelaAcordo> {
  const row = await prisma.agreementInstallment.create({ data: parcelaToData(item) });
  return mapInstallmentToParcela(row);
}

export async function updateAgreementInstallment(item: ParcelaAcordo): Promise<ParcelaAcordo> {
  const data = parcelaToData(item);
  const row = await prisma.agreementInstallment.update({
    where: { id: item.id },
    data: { ...data, id: undefined },
  });
  return mapInstallmentToParcela(row);
}

function pagamentoToData(item: PagamentoAcordo) {
  return {
    id: item.id,
    proposalId: item.propostaId,
    installmentId: item.parcelaId,
    unitId: item.unidadeId,
    amount: decimalFromString(item.valor) ?? 0,
    paidAt: dateFromIsoDateTime(item.dataPagamento) ?? new Date(),
    proofReference: texto(item.referenciaComprovante),
    confirmation: item.confirmacao,
    createdAt: dateFromIsoDateTime(item.criadoEm) ?? new Date(),
    registeredById: item.registradoPorId,
  };
}

export async function listAgreementPayments(): Promise<PagamentoAcordo[]> {
  const rows = await prisma.agreementPayment.findMany({
    orderBy: [{ paidAt: "asc" }, { id: "asc" }],
  });
  return rows.map(mapPaymentToPagamento);
}

export async function createAgreementPayment(item: PagamentoAcordo): Promise<PagamentoAcordo> {
  const row = await prisma.agreementPayment.create({ data: pagamentoToData(item) });
  return mapPaymentToPagamento(row);
}

export async function findAgreementInstallmentById(id: string): Promise<ParcelaAcordo | null> {
  const row = await prisma.agreementInstallment.findUnique({ where: { id } });
  return row ? mapInstallmentToParcela(row) : null;
}

export async function findAgreementPaymentById(id: string): Promise<PagamentoAcordo | null> {
  const row = await prisma.agreementPayment.findUnique({ where: { id } });
  return row ? mapPaymentToPagamento(row) : null;
}

export async function updateAgreementPayment(item: PagamentoAcordo): Promise<PagamentoAcordo> {
  const data = pagamentoToData(item);
  const row = await prisma.agreementPayment.update({
    where: { id: item.id },
    data: { ...data, id: undefined },
  });
  return mapPaymentToPagamento(row);
}
