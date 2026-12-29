import { DocumentoJuridico, EncaminhamentoJuridico } from "@/data/catalogo";
import { prisma } from "@/lib/db/prisma";
import { dateFromIsoDateTime, mapLegalDocToDocumento, mapReferralToEncaminhamento } from "@/lib/db/mappers";

function texto(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function encaminhamentoToData(item: EncaminhamentoJuridico) {
  return {
    id: item.id,
    condominio_id: item.condominioId,
    unidade_id: item.unidadeId,
    usuario_id: item.usuarioId,
    encaminhado_em: dateFromIsoDateTime(item.encaminhadoEm) ?? new Date(),
    situacao: item.status,
    advogado_responsavel: item.advogadoResponsavel,
    observacoes: texto(item.observacoes),
    debito_ids_json: JSON.stringify(item.debitoIds ?? []),
    resumo_contexto: texto(item.resumoContexto),
    atualizado_em: dateFromIsoDateTime(item.atualizadoEm) ?? new Date(),
    atualizado_por_id: item.atualizadoPorId,
  };
}

function documentoToData(item: DocumentoJuridico) {
  return {
    id: item.id,
    encaminhamento_id: item.encaminhamentoId,
    titulo: item.titulo,
    descricao: texto(item.descricao),
    referencia_arquivo: texto(item.referenciaArquivo),
    registrado_em: dateFromIsoDateTime(item.registradoEm) ?? new Date(),
    registrado_por_id: item.registradoPorId,
  };
}

export async function listLegalReferrals(): Promise<EncaminhamentoJuridico[]> {
  const rows = await prisma.encaminhamento_juridico.findMany({
    orderBy: [{ encaminhado_em: "asc" }, { id: "asc" }],
  });
  return rows.map(mapReferralToEncaminhamento);
}

export async function listLegalReferralsByUnitId(unitId: number): Promise<EncaminhamentoJuridico[]> {
  if (!Number.isFinite(unitId) || unitId <= 0) return [];
  const rows = await prisma.encaminhamento_juridico.findMany({
    where: { unidade_id: unitId },
    orderBy: [{ encaminhado_em: "asc" }, { id: "asc" }],
  });
  return rows.map(mapReferralToEncaminhamento);
}

export async function findLegalReferralById(id: string): Promise<EncaminhamentoJuridico | null> {
  const row = await prisma.encaminhamento_juridico.findUnique({ where: { id } });
  return row ? mapReferralToEncaminhamento(row) : null;
}

export async function createLegalReferral(item: EncaminhamentoJuridico): Promise<EncaminhamentoJuridico> {
  const row = await prisma.encaminhamento_juridico.create({ data: encaminhamentoToData(item) });
  return mapReferralToEncaminhamento(row);
}

export async function updateLegalReferral(item: EncaminhamentoJuridico): Promise<EncaminhamentoJuridico> {
  const data = encaminhamentoToData(item);
  const row = await prisma.encaminhamento_juridico.update({
    where: { id: item.id },
    data: { ...data, id: undefined },
  });
  return mapReferralToEncaminhamento(row);
}

export async function deleteLegalReferralById(id: string): Promise<void> {
  await prisma.encaminhamento_juridico.delete({ where: { id } });
}

export async function listLegalDocuments(): Promise<DocumentoJuridico[]> {
  const rows = await prisma.documento_juridico.findMany({
    orderBy: [{ registrado_em: "asc" }, { id: "asc" }],
  });
  return rows.map(mapLegalDocToDocumento);
}

export async function listLegalDocumentsByReferral(referralId: string): Promise<DocumentoJuridico[]> {
  const rows = await prisma.documento_juridico.findMany({
    where: { encaminhamento_id: referralId },
    orderBy: { registrado_em: "asc" },
  });
  return rows.map(mapLegalDocToDocumento);
}

export async function createLegalDocument(item: DocumentoJuridico): Promise<DocumentoJuridico> {
  const row = await prisma.documento_juridico.create({ data: documentoToData(item) });
  return mapLegalDocToDocumento(row);
}