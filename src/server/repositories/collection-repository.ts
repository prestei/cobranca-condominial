import { AtribuicaoCobranca } from "@/data/catalogo";
import { prisma } from "@/lib/db/prisma";
import { dateFromIsoDateTime, mapAssignmentToAtribuicao } from "@/lib/db/mappers";

function texto(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function atribuicaoToData(item: AtribuicaoCobranca) {
  return {
    id: item.id,
    unidade_id: item.unidadeId,
    atendente_id: item.atendenteId,
    atribuido_por_id: item.atribuidoPorId,
    atribuido_em: dateFromIsoDateTime(item.atribuidoEm) ?? new Date(),
    encerrado_em: item.encerradoEm ? dateFromIsoDateTime(item.encerradoEm) : null,
    motivo: texto(item.motivo),
    anterior_atendente_id: item.anteriorAtendenteId,
  };
}

export async function listCollectionAssignments(): Promise<AtribuicaoCobranca[]> {
  const rows = await prisma.atribuicao_cobranca.findMany({ orderBy: { id: "asc" } });
  return rows.map(mapAssignmentToAtribuicao);
}

export async function findCollectionAssignmentById(id: number): Promise<AtribuicaoCobranca | null> {
  const row = await prisma.atribuicao_cobranca.findUnique({ where: { id } });
  return row ? mapAssignmentToAtribuicao(row) : null;
}

export async function findOpenAssignmentByUnit(unitId: number): Promise<AtribuicaoCobranca | null> {
  const row = await prisma.atribuicao_cobranca.findFirst({
    where: { unidade_id: unitId, encerrado_em: null },
    orderBy: { atribuido_em: "desc" },
  });
  return row ? mapAssignmentToAtribuicao(row) : null;
}

export async function nextCollectionAssignmentId(): Promise<number> {
  const agg = await prisma.atribuicao_cobranca.aggregate({ _max: { id: true } });
  return (agg._max.id ?? 0) + 1;
}

export async function createCollectionAssignment(item: AtribuicaoCobranca): Promise<AtribuicaoCobranca> {
  const row = await prisma.atribuicao_cobranca.create({ data: atribuicaoToData(item) });
  return mapAssignmentToAtribuicao(row);
}

export async function updateCollectionAssignment(item: AtribuicaoCobranca): Promise<AtribuicaoCobranca> {
  const data = atribuicaoToData(item);
  const row = await prisma.atribuicao_cobranca.update({
    where: { id: item.id },
    data: { ...data, id: undefined },
  });
  return mapAssignmentToAtribuicao(row);
}

/** Substitui todas as atribuições (uso em redistribuição em lote). */
export async function replaceAllCollectionAssignments(itens: AtribuicaoCobranca[]): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.atribuicao_cobranca.deleteMany();
    for (const item of itens) {
      await tx.atribuicao_cobranca.create({ data: atribuicaoToData(item) });
    }
  });
}

export async function upsertCollectionAssignments(itens: AtribuicaoCobranca[]): Promise<void> {
  for (const item of itens) {
    await prisma.atribuicao_cobranca.upsert({
      where: { id: item.id },
      create: atribuicaoToData(item),
      update: {
        unidade_id: item.unidadeId,
        atendente_id: item.atendenteId,
        atribuido_por_id: item.atribuidoPorId,
        atribuido_em: dateFromIsoDateTime(item.atribuidoEm) ?? new Date(),
        encerrado_em: item.encerradoEm ? dateFromIsoDateTime(item.encerradoEm) : null,
        motivo: texto(item.motivo),
        anterior_atendente_id: item.anteriorAtendenteId,
      },
    });
  }
}