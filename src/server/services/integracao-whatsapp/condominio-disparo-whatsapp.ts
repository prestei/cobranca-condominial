import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

export async function listarIdsCondominiosDisparoWhatsappAtivo(): Promise<number[]> {
  const rows = await prisma.$queryRaw<Array<{ id: number }>>`
    SELECT id FROM condominium WHERE disparo_whatsapp_ativo = true ORDER BY id ASC
  `;
  return rows.map((row) => row.id);
}

export async function aplicarCondominiosDisparoWhatsappAtivos(condominioIds: number[]): Promise<number[]> {
  const ids = [...new Set(condominioIds.filter((id) => Number.isInteger(id) && id > 0))].sort((a, b) => a - b);
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`UPDATE condominium SET disparo_whatsapp_ativo = false`;
    if (ids.length > 0) {
      await tx.$executeRaw`
        UPDATE condominium SET disparo_whatsapp_ativo = true
        WHERE id IN (${Prisma.join(ids)})
      `;
    }
  });
  return ids;
}