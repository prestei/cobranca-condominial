import "server-only";

import { prisma } from "@/lib/db/prisma";

export async function listarIdsCondominiosDisparoWhatsappAtivo(): Promise<number[]> {
  const rows = await prisma.condominio.findMany({
    where: { disparo_whatsapp_ativo: true },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  return rows.map((row) => row.id);
}

export async function aplicarCondominiosDisparoWhatsappAtivos(condominioIds: number[]): Promise<number[]> {
  const ids = [...new Set(condominioIds.filter((id) => Number.isInteger(id) && id > 0))].sort((a, b) => a - b);
  await prisma.$transaction(async (tx) => {
    await tx.condominio.updateMany({ data: { disparo_whatsapp_ativo: false } });
    if (ids.length > 0) {
      await tx.condominio.updateMany({
        where: { id: { in: ids } },
        data: { disparo_whatsapp_ativo: true },
      });
    }
  });
  return ids;
}