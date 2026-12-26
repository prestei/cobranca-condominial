import { Atendimento } from "@/data/catalogo";
import { prisma } from "@/lib/db/prisma";
import { dateFromIsoDateTime, mapTicketToAtendimento } from "@/lib/db/mappers";

function texto(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function intOuNull(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function atendimentoToData(item: Atendimento) {
  return {
    id: item.id,
    unidade_id: intOuNull(item.unidadeId) ?? 0,
    responsavel_id: intOuNull(item.responsavelId),
    usuario_id: item.usuarioId,
    data_hora: dateFromIsoDateTime(item.dataHora) ?? new Date(),
    canal: texto(item.canal),
    respondeu: texto(item.respondeu),
    motivo: texto(item.motivo),
    assunto: texto(item.assunto),
    descricao: texto(item.descricao),
    situacao: item.status,
    data_proxima_acao: item.dataProximaAcao ? dateFromIsoDateTime(item.dataProximaAcao) : null,
    proxima_acao: texto(item.proximaAcao),
    retorno_concluido_em: item.retornoConcluidoEm ? dateFromIsoDateTime(item.retornoConcluidoEm) : null,
    retorno_concluido_por_id: item.retornoConcluidoPorId,
  };
}

export async function listServiceTickets(): Promise<Atendimento[]> {
  const rows = await prisma.atendimento.findMany({ orderBy: [{ data_hora: "asc" }, { id: "asc" }] });
  return rows.map(mapTicketToAtendimento);
}

/** Atendimentos restritos às unidades do escopo — evita carregar a tabela inteira na API. */
export async function listServiceTicketsForUnitIds(unitIds: number[]): Promise<Atendimento[]> {
  const ids = [...new Set(unitIds)].filter((id) => Number.isFinite(id) && id > 0);
  if (ids.length === 0) return [];
  const rows = await prisma.atendimento.findMany({
    where: { unidade_id: { in: ids } },
    orderBy: [{ data_hora: "desc" }, { id: "asc" }],
  });
  return rows.map(mapTicketToAtendimento);
}

export async function findServiceTicketById(id: string): Promise<Atendimento | null> {
  const row = await prisma.atendimento.findUnique({ where: { id } });
  return row ? mapTicketToAtendimento(row) : null;
}

export async function createServiceTicket(item: Atendimento): Promise<Atendimento> {
  const row = await prisma.atendimento.create({ data: atendimentoToData(item) });
  return mapTicketToAtendimento(row);
}

export async function updateServiceTicket(item: Atendimento): Promise<Atendimento> {
  const data = atendimentoToData(item);
  const row = await prisma.atendimento.update({
    where: { id: item.id },
    data: { ...data, id: undefined },
  });
  return mapTicketToAtendimento(row);
}

export async function deleteServiceTicket(id: string): Promise<void> {
  await prisma.atendimento.delete({ where: { id } });
}