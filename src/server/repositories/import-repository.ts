import { Importacao } from "@/data/catalogo";
import { prisma } from "@/lib/db/prisma";
import { dateFromIsoDateTime, mapImportToImportacao } from "@/lib/db/mappers";

function texto(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function intOuNull(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function importacaoToData(item: Importacao) {
  return {
    id: item.id,
    processo_id: texto(item.processoId),
    origem: texto(item.origem),
    tipo: item.tipo,
    arquivo: texto(item.arquivo),
    situacao: item.status,
    quantidade_registros: intOuNull(item.quantidadeRegistros),
    quantidade_importados: intOuNull(item.quantidadeImportados),
    quantidade_atualizados: intOuNull(item.quantidadeAtualizados),
    quantidade_ignorados: intOuNull(item.quantidadeIgnorados),
    quantidade_erros: intOuNull(item.quantidadeErros),
    observacao_interna: texto(item.observacaoInterna),
    usuario_id: item.usuarioId,
    iniciado_em: item.iniciadoEm ? dateFromIsoDateTime(item.iniciadoEm) : null,
    usuario_aprovacao_id: item.usuarioAprovacaoId,
    aprovado_em: item.aprovadoEm ? dateFromIsoDateTime(item.aprovadoEm) : null,
    data_importacao: dateFromIsoDateTime(item.dataImportacao) ?? new Date(),
  };
}

export async function listImports(): Promise<Importacao[]> {
  const rows = await prisma.importacao.findMany({ orderBy: { id: "asc" } });
  return rows.map(mapImportToImportacao);
}

export async function findImportByProcessId(processId: string): Promise<Importacao | null> {
  const trimmed = processId.trim();
  if (!trimmed) return null;
  const row = await prisma.importacao.findFirst({
    where: { processo_id: trimmed },
    orderBy: { id: "desc" },
  });
  return row ? mapImportToImportacao(row) : null;
}

export async function findImportById(id: number): Promise<Importacao | null> {
  const row = await prisma.importacao.findUnique({ where: { id } });
  return row ? mapImportToImportacao(row) : null;
}

export async function nextImportId(): Promise<number> {
  const agg = await prisma.importacao.aggregate({ _max: { id: true } });
  return (agg._max.id ?? 0) + 1;
}

export async function createImport(item: Importacao): Promise<Importacao> {
  const row = await prisma.importacao.create({ data: importacaoToData(item) });
  return mapImportToImportacao(row);
}

export async function updateImport(item: Importacao): Promise<Importacao> {
  const data = importacaoToData(item);
  const row = await prisma.importacao.update({
    where: { id: item.id },
    data: { ...data, id: undefined },
  });
  return mapImportToImportacao(row);
}

/** Grava ou atualiza rascunho / etapa intermediária do fluxo de importação (fora do save em massa na confirmação). */
export async function upsertImport(item: Importacao): Promise<Importacao> {
  const data = importacaoToData(item);
  const row = await prisma.importacao.upsert({
    where: { id: item.id },
    create: data,
    update: { ...data, id: undefined },
  });
  return mapImportToImportacao(row);
}

export async function deleteImport(id: number): Promise<void> {
  await prisma.importacao.delete({ where: { id } });
}
