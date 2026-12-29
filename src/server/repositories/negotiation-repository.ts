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

function propostaPersistFields(
  item: Omit<PropostaNegociacao, "id">,
  options?: { clearQueueWhenEmpty?: boolean },
) {
  return {
    condominio_id: item.condominioId,
    unidade_id: item.unidadeId,
    usuario_id: item.usuarioId,
    criado_em: dateFromIsoDateTime(item.criadoEm) ?? new Date(),
    situacao: item.status,
    valor_proposto: decimalFromString(item.valorProposto) ?? 0,
    valor_entrada: decimalFromString(item.valorEntrada ?? "0") ?? 0,
    observacoes: texto(item.observacoes),
    debito_ids_json: JSON.stringify(item.debitoIds ?? []),
    acordo_confirmado_em: item.acordoConfirmadoEm ? dateFromIsoDateTime(item.acordoConfirmadoEm) : null,
    acordo_confirmado_por_id: item.acordoConfirmadoPorId,
    termos_aprovados: texto(item.termosAprovados),
    advogado_responsavel_id: item.advogadoResponsavelId,
    valor_divida_original: item.valorDividaOriginal ? decimalFromString(item.valorDividaOriginal) : null,
    valor_divida_atualizada: item.valorDividaAtualizada ? decimalFromString(item.valorDividaAtualizada) : null,
    quantidade_parcelas: item.quantidadeParcelas,
    valores_definidos_por_id: item.valoresDefinidosPorId,
    valores_aprovados_por_id: item.valoresAprovadosPorId,
    ...negotiationQueueFields(item, { clearWhenEmpty: options?.clearQueueWhenEmpty }),
    assuncao_juridica_em: item.assuncaoJuridicaEm?.trim()
      ? dateFromIsoDateTime(item.assuncaoJuridicaEm)
      : null,
    assuncao_juridica_por_usuario_id: item.assuncaoJuridicaPorId,
    assuncao_juridica_encaminhamento_id: item.encaminhamentoJuridicoAssuncaoId?.trim() || null,
    documentos_enviados_em: item.documentsSentAt?.trim() ? dateFromIsoDateTime(item.documentsSentAt) : null,
    documentos_enviados_por_id: item.documentsSentById,
    confirmacao_em: item.confirmationAt?.trim() ? dateFromIsoDateTime(item.confirmationAt) : null,
    confirmacao_por_id: item.confirmationById,
    boletos_condominio_enviados_em: item.condoBoletosSentAt?.trim()
      ? dateFromIsoDateTime(item.condoBoletosSentAt)
      : null,
    boletos_condominio_enviados_por_id: item.condoBoletosSentById,
    encaminhado_em: item.forwardedAt?.trim() ? dateFromIsoDateTime(item.forwardedAt) : null,
    encaminhado_por_id: item.forwardedById,
    homologado_em: item.homologatedAt?.trim() ? dateFromIsoDateTime(item.homologatedAt) : null,
    homologado_por_id: item.homologatedById,
    minuta_id_documento_google: item.minutaGoogleDocumentId?.trim() || null,
    minuta_google_document_em: item.minutaGoogleDocumentEm?.trim()
      ? dateFromIsoDateTime(item.minutaGoogleDocumentEm)
      : null,
    minuta_clicksign_envelope_id: item.minutaClicksignEnvelopeId?.trim() || null,
    minuta_clicksign_documento_id: item.minutaClicksignDocumentoId?.trim() || null,
    minuta_clicksign_signer_devedor_id: item.minutaClicksignSignerDevedorId?.trim() || null,
    minuta_clicksign_signer_escritorio_id: item.minutaClicksignSignerEscritorioId?.trim() || null,
    minuta_clicksign_link_devedor: item.minutaClicksignLinkDevedor?.trim() || null,
    minuta_clicksign_link_escritorio: item.minutaClicksignLinkEscritorio?.trim() || null,
    minuta_clicksign_enviado_em: item.minutaClicksignEnviadoEm?.trim()
      ? dateFromIsoDateTime(item.minutaClicksignEnviadoEm)
      : null,
  };
}

function propostaToData(item: PropostaNegociacao, options?: { clearQueueWhenEmpty?: boolean }) {
  return {
    id: item.id,
    ...propostaPersistFields(item, options),
  };
}

async function syncProposalDebts(proposalId: number, debitoIds: number[]) {
  const existentes = await prisma.proposta_negociacao_debito.findMany({ where: { proposta_id: proposalId } });
  const idsNovos = new Set(debitoIds);
  const remover = existentes.filter((item) => !idsNovos.has(item.debito_id));
  if (remover.length > 0) {
    await prisma.proposta_negociacao_debito.deleteMany({
      where: { id: { in: remover.map((item) => item.id) } },
    });
  }
  const idsExistentes = new Set(existentes.map((item) => item.debito_id));
  for (const debtId of debitoIds) {
    if (idsExistentes.has(debtId)) continue;
    await prisma.proposta_negociacao_debito.create({
      data: { proposta_id: proposalId, debito_id: debtId },
    });
  }
}

export async function listNegotiationProposals(): Promise<PropostaNegociacao[]> {
  const rows = await prisma.proposta_negociacao.findMany({
    orderBy: [{ criado_em: "asc" }, { id: "asc" }],
  });
  return rows.map(mapProposalToProposta);
}

export async function listNegotiationProposalsByUnitId(unitId: number): Promise<PropostaNegociacao[]> {
  if (!Number.isFinite(unitId) || unitId <= 0) return [];
  const rows = await prisma.proposta_negociacao.findMany({
    where: { unidade_id: unitId },
    orderBy: [{ criado_em: "asc" }, { id: "asc" }],
  });
  return rows.map(mapProposalToProposta);
}

export async function listNegotiationProposalsByCondominiumIds(
  condominiumIds: number[],
): Promise<PropostaNegociacao[]> {
  const ids = [...new Set(condominiumIds)].filter((id) => id > 0);
  if (ids.length === 0) return [];
  const rows = await prisma.proposta_negociacao.findMany({
    where: { condominio_id: { in: ids } },
    orderBy: [{ criado_em: "asc" }, { id: "asc" }],
  });
  return rows.map(mapProposalToProposta);
}

export async function findNegotiationProposalById(id: number): Promise<PropostaNegociacao | null> {
  const row = await prisma.proposta_negociacao.findUnique({ where: { id } });
  return row ? mapProposalToProposta(row) : null;
}

export async function listNegotiationProposalsByIds(ids: number[]): Promise<PropostaNegociacao[]> {
  const unique = [...new Set(ids.filter((id) => Number.isFinite(id) && id > 0))];
  if (unique.length === 0) return [];
  const rows = await prisma.proposta_negociacao.findMany({
    where: { id: { in: unique } },
    orderBy: [{ criado_em: "asc" }, { id: "asc" }],
  });
  return rows.map(mapProposalToProposta);
}

export async function createNegotiationProposal(
  item: Omit<PropostaNegociacao, "id">,
): Promise<PropostaNegociacao> {
  const row = await prisma.proposta_negociacao.create({ data: propostaPersistFields(item) });
  await syncProposalDebts(row.id, item.debitoIds ?? []);
  return mapProposalToProposta(row);
}

function propostaToUpdateData(item: PropostaNegociacao, options?: { clearQueueWhenEmpty?: boolean }) {
  const full = propostaToData(item, options);
  const {
    id: _id,
    condominio_id: _condominioId,
    unidade_id: _unidadeId,
    usuario_id: _usuarioId,
    criado_em: _criadoEm,
    ...updateData
  } = full;
  return updateData;
}

export async function updateNegotiationProposal(item: PropostaNegociacao): Promise<PropostaNegociacao> {
  const row = await prisma.proposta_negociacao.update({
    where: { id: item.id },
    data: propostaToUpdateData(item, { clearQueueWhenEmpty: true }),
  });
  await syncProposalDebts(item.id, item.debitoIds ?? []);
  return mapProposalToProposta(row);
}

/** Grava assunção jurídica sem reenviar FKs da proposta (evita conflito UpdateInput vs Unchecked no Prisma 6). */
export async function registrarAssuncaoJuridicaProposta(
  propostaId: number,
  payload: {
    assuncaoEm: string;
    advogadoUserId: number;
    encaminhamentoId: string;
    definirAdvogadoResponsavelSeVazio?: boolean;
  },
): Promise<PropostaNegociacao> {
  const data: Prisma.proposta_negociacaoUpdateInput = {
    assuncao_juridica_em: dateFromIsoDateTime(payload.assuncaoEm) ?? new Date(),
    assuncao_juridica_por: { connect: { id: payload.advogadoUserId } },
    assuncao_juridica_encaminhamento: { connect: { id: payload.encaminhamentoId } },
  };
  if (payload.definirAdvogadoResponsavelSeVazio) {
    data.advogado_responsavel = { connect: { id: payload.advogadoUserId } };
  }
  const row = await prisma.proposta_negociacao.update({ where: { id: propostaId }, data });
  return mapProposalToProposta(row);
}

function parcelaToData(item: ParcelaAcordo) {
  return {
    id: item.id,
    proposta_id: item.propostaId,
    condominio_id: item.condominioId,
    unidade_id: item.unidadeId,
    numero: item.numero,
    valor_previsto: decimalFromString(item.valorPrevisto) ?? 0,
    vencimento_em: dateFromIsoDate(item.vencimentoEm) ?? new Date(),
    criado_em: dateFromIsoDateTime(item.criadoEm) ?? new Date(),
    criado_por_id: item.criadoPorId,
    cancelado_em: item.canceladoEm ? dateFromIsoDateTime(item.canceladoEm) : null,
  };
}

export async function listAgreementInstallments(): Promise<ParcelaAcordo[]> {
  const rows = await prisma.acordo_parcela.findMany({
    orderBy: [{ proposta_id: "asc" }, { numero: "asc" }],
  });
  return rows.map(mapInstallmentToParcela);
}

export async function listAgreementInstallmentsByProposal(proposalId: number): Promise<ParcelaAcordo[]> {
  const rows = await prisma.acordo_parcela.findMany({
    where: { proposta_id: proposalId },
    orderBy: { numero: "asc" },
  });
  return rows.map(mapInstallmentToParcela);
}

export async function createAgreementInstallment(item: ParcelaAcordo): Promise<ParcelaAcordo> {
  const row = await prisma.acordo_parcela.create({ data: parcelaToData(item) });
  return mapInstallmentToParcela(row);
}

export async function updateAgreementInstallment(item: ParcelaAcordo): Promise<ParcelaAcordo> {
  const data = parcelaToData(item);
  const row = await prisma.acordo_parcela.update({
    where: { id: item.id },
    data: { ...data, id: undefined },
  });
  return mapInstallmentToParcela(row);
}

function pagamentoToData(item: PagamentoAcordo) {
  return {
    id: item.id,
    proposta_id: item.propostaId,
    parcela_id: item.parcelaId,
    unidade_id: item.unidadeId,
    valor: decimalFromString(item.valor) ?? 0,
    data_pagamento: dateFromIsoDateTime(item.dataPagamento) ?? new Date(),
    referencia_comprovante: texto(item.referenciaComprovante),
    confirmacao: item.confirmacao,
    criado_em: dateFromIsoDateTime(item.criadoEm) ?? new Date(),
    registrado_por_id: item.registradoPorId,
  };
}

export async function listAgreementPayments(): Promise<PagamentoAcordo[]> {
  const rows = await prisma.acordo_pagamento.findMany({
    orderBy: [{ data_pagamento: "asc" }, { id: "asc" }],
  });
  return rows.map(mapPaymentToPagamento);
}

export async function listAgreementPaymentsByUnitId(unitId: number): Promise<PagamentoAcordo[]> {
  if (!Number.isFinite(unitId) || unitId <= 0) return [];
  const rows = await prisma.acordo_pagamento.findMany({
    where: { unidade_id: unitId },
    orderBy: [{ data_pagamento: "asc" }, { id: "asc" }],
  });
  return rows.map(mapPaymentToPagamento);
}

export async function createAgreementPayment(item: PagamentoAcordo): Promise<PagamentoAcordo> {
  const row = await prisma.acordo_pagamento.create({ data: pagamentoToData(item) });
  return mapPaymentToPagamento(row);
}

export async function findAgreementInstallmentById(id: string): Promise<ParcelaAcordo | null> {
  const row = await prisma.acordo_parcela.findUnique({ where: { id } });
  return row ? mapInstallmentToParcela(row) : null;
}

export async function findAgreementPaymentById(id: string): Promise<PagamentoAcordo | null> {
  const row = await prisma.acordo_pagamento.findUnique({ where: { id } });
  return row ? mapPaymentToPagamento(row) : null;
}

export async function updateAgreementPayment(item: PagamentoAcordo): Promise<PagamentoAcordo> {
  const data = pagamentoToData(item);
  const row = await prisma.acordo_pagamento.update({
    where: { id: item.id },
    data: { ...data, id: undefined },
  });
  return mapPaymentToPagamento(row);
}