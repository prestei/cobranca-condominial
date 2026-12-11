import { Unidade, Vinculo } from "@/data/catalogo";
import { prisma } from "@/lib/db/prisma";
import { mapUnitToUnidade, mapUnitLinkToVinculo } from "@/lib/db/mappers";

function texto(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function unidadeToData(item: Unidade) {
  return {
    id: item.id,
    condominio_id: item.condominioId,
    identificacao: item.identificacao,
    bloco: texto(item.bloco),
    tipo: item.tipo,
    situacao_unidade: item.status,
    situacao: item.situacao,
  };
}

function vinculoToData(item: Vinculo) {
  return {
    id: item.id,
    unidade_id: item.unidadeId,
    responsavel_id: item.responsavelId,
    tipo_vinculo: item.tipoVinculo,
    principal: Boolean(item.principal),
    observacoes: texto(item.observacoes),
  };
}

export async function listUnits(): Promise<Unidade[]> {
  const rows = await prisma.unidade.findMany({ orderBy: { id: "asc" } });
  return rows.map(mapUnitToUnidade);
}

export async function listUnitsByCondominium(condominiumId: number): Promise<Unidade[]> {
  const rows = await prisma.unidade.findMany({
    where: { condominio_id: condominiumId },
    orderBy: { id: "asc" },
  });
  return rows.map(mapUnitToUnidade);
}

export async function listUnitsByCondominiumIds(condominiumIds: number[]): Promise<Unidade[]> {
  const ids = [...new Set(condominiumIds)].filter((id) => id > 0);
  if (ids.length === 0) return [];
  const rows = await prisma.unidade.findMany({
    where: { condominio_id: { in: ids } },
    orderBy: { id: "asc" },
  });
  return rows.map(mapUnitToUnidade);
}

export async function findUnitById(id: number): Promise<Unidade | null> {
  const row = await prisma.unidade.findUnique({ where: { id } });
  return row ? mapUnitToUnidade(row) : null;
}

export async function unitIdentificationExists(
  condominioId: number,
  identificacao: string,
  excludeId: number | null,
): Promise<boolean> {
  const row = await prisma.unidade.findFirst({
    where: {
      condominio_id: condominioId,
      identificacao: identificacao.trim(),
      ...(excludeId !== null ? { NOT: { id: excludeId } } : {}),
    },
  });
  return Boolean(row);
}

export async function nextUnitId(): Promise<number> {
  const agg = await prisma.unidade.aggregate({ _max: { id: true } });
  return (agg._max.id ?? 0) + 1;
}

export async function createUnit(item: Unidade): Promise<Unidade> {
  const row = await prisma.unidade.create({ data: unidadeToData(item) });
  return mapUnitToUnidade(row);
}

export async function updateUnit(item: Unidade): Promise<Unidade> {
  const row = await prisma.unidade.update({
    where: { id: item.id },
    data: {
      condominio_id: item.condominioId,
      identificacao: item.identificacao,
      bloco: texto(item.bloco),
      tipo: item.tipo,
      situacao_unidade: item.status,
      situacao: item.situacao,
    },
  });
  return mapUnitToUnidade(row);
}

export async function deleteUnit(id: number): Promise<void> {
  await prisma.unidade.deleteMany({ where: { id } });
}

export async function listUnitLinks(): Promise<Vinculo[]> {
  const rows = await prisma.unidade_responsavel.findMany({ orderBy: { id: "asc" } });
  return rows.map(mapUnitLinkToVinculo);
}

export async function listUnitLinksByUnit(unitId: number): Promise<Vinculo[]> {
  const rows = await prisma.unidade_responsavel.findMany({
    where: { unidade_id: unitId },
    orderBy: { id: "asc" },
  });
  return rows.map(mapUnitLinkToVinculo);
}

export async function listUnitLinksByUnitIds(unitIds: number[]): Promise<Vinculo[]> {
  const ids = [...new Set(unitIds)].filter((id) => id > 0);
  if (ids.length === 0) return [];
  const rows = await prisma.unidade_responsavel.findMany({
    where: { unidade_id: { in: ids } },
    orderBy: { id: "asc" },
  });
  return rows.map(mapUnitLinkToVinculo);
}

export async function findUnitLinkById(id: number): Promise<Vinculo | null> {
  const row = await prisma.unidade_responsavel.findUnique({ where: { id } });
  return row ? mapUnitLinkToVinculo(row) : null;
}

export async function nextUnitLinkId(): Promise<number> {
  const agg = await prisma.unidade_responsavel.aggregate({ _max: { id: true } });
  return (agg._max.id ?? 0) + 1;
}

export async function createUnitLink(item: Vinculo): Promise<Vinculo> {
  const row = await prisma.unidade_responsavel.create({ data: vinculoToData(item) });
  return mapUnitLinkToVinculo(row);
}

export async function updateUnitLink(item: Vinculo): Promise<Vinculo> {
  const row = await prisma.unidade_responsavel.update({
    where: { id: item.id },
    data: {
      unidade_id: item.unidadeId,
      responsavel_id: item.responsavelId,
      tipo_vinculo: item.tipoVinculo,
      principal: Boolean(item.principal),
      observacoes: texto(item.observacoes),
    },
  });
  return mapUnitLinkToVinculo(row);
}

export async function deleteUnitLink(id: number): Promise<void> {
  await prisma.unidade_responsavel.deleteMany({ where: { id } });
}

export async function clearPrimaryLinksForUnit(unitId: number): Promise<void> {
  await prisma.unidade_responsavel.updateMany({
    where: { unidade_id: unitId, principal: true },
    data: { principal: false },
  });
}