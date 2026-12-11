import { prisma } from "@/lib/db/prisma";
import { isoDate } from "@/lib/db/mappers";
import type { PeriodoInadimplenciaUnidade } from "@/lib/unidades/delinquency-periods";

function mapPeriod(row: {
  id: number;
  unidade_id: number;
  inicio_em: Date;
  fim_em: Date | null;
  usuario_abertura_id: number | null;
  usuario_encerramento_id: number | null;
}): PeriodoInadimplenciaUnidade {
  return {
    id: row.id,
    unidadeId: row.unidade_id,
    inicioEm: isoDate(row.inicio_em),
    fimEm: row.fim_em ? isoDate(row.fim_em) : null,
    usuarioAberturaId: row.usuario_abertura_id,
    usuarioEncerramentoId: row.usuario_encerramento_id,
  };
}

export async function listOpenDelinquencyPeriodByUnit(
  unitId: number,
): Promise<PeriodoInadimplenciaUnidade | null> {
  const row = await prisma.unidade_periodo_inadimplencia.findFirst({
    where: { unidade_id: unitId, fim_em: null },
    orderBy: { inicio_em: "desc" },
  });
  return row ? mapPeriod(row) : null;
}

export async function listDelinquencyPeriodsByUnit(unitId: number): Promise<PeriodoInadimplenciaUnidade[]> {
  const rows = await prisma.unidade_periodo_inadimplencia.findMany({
    where: { unidade_id: unitId },
    orderBy: { inicio_em: "asc" },
  });
  return rows.map(mapPeriod);
}

export async function openDelinquencyPeriod(
  unitId: number,
  inicioEm: string,
  userId: number | null,
): Promise<PeriodoInadimplenciaUnidade> {
  const row = await prisma.unidade_periodo_inadimplencia.create({
    data: {
      unidade_id: unitId,
      inicio_em: new Date(`${inicioEm}T00:00:00.000Z`),
      usuario_abertura_id: userId,
    },
  });
  return mapPeriod(row);
}

export async function closeDelinquencyPeriod(
  periodId: number,
  fimEm: string,
  userId: number | null,
): Promise<PeriodoInadimplenciaUnidade> {
  const row = await prisma.unidade_periodo_inadimplencia.update({
    where: { id: periodId },
    data: {
      fim_em: new Date(`${fimEm}T00:00:00.000Z`),
      usuario_encerramento_id: userId,
    },
  });
  return mapPeriod(row);
}