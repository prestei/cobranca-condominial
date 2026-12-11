import "server-only";

import { prisma } from "@/lib/db/prisma";

export type CondominioDisparoWhatsapp = {
  id: number;
  connectionId: string | null;
};

export async function listarIdsCondominiosDisparoWhatsappAtivo(): Promise<number[]> {
  const rows = await listarCondominiosDisparoWhatsappAtivo();
  return rows.map((row) => row.id);
}

export async function listarCondominiosDisparoWhatsappAtivo(): Promise<CondominioDisparoWhatsapp[]> {
  const rows = await prisma.condominio.findMany({
    where: { disparo_whatsapp_ativo: true },
    select: { id: true, disparo_whatsapp_connection_id: true },
    orderBy: { id: "asc" },
  });
  return rows.map((row) => ({
    id: row.id,
    connectionId: row.disparo_whatsapp_connection_id?.trim() || null,
  }));
}

export async function mapaConexoesDisparoPorCondominio(): Promise<Record<string, string>> {
  const rows = await listarCondominiosDisparoWhatsappAtivo();
  const mapa: Record<string, string> = {};
  for (const row of rows) {
    if (row.connectionId) mapa[String(row.id)] = row.connectionId;
  }
  return mapa;
}

function normalizarConnectionId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const id = raw.trim();
  return id || null;
}

/**
 * Ativa condomínios para disparo e associa cada um a uma conexão WhatsApp do assistente.
 * `conexoesPorCondominio` usa chave string do id do condomínio.
 */
export async function aplicarCondominiosDisparoWhatsappAtivos(
  condominioIds: number[],
  conexoesPorCondominio: Record<string, string> = {},
): Promise<{ ids: number[]; conexoesPorCondominio: Record<string, string> }> {
  const ids = [...new Set(condominioIds.filter((id) => Number.isInteger(id) && id > 0))].sort(
    (a, b) => a - b,
  );

  for (const id of ids) {
    const connectionId = normalizarConnectionId(conexoesPorCondominio[String(id)]);
    if (!connectionId) {
      throw new Error(
        `Selecione a conexão WhatsApp do condomínio ${id} antes de ativar o disparo.`,
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.condominio.updateMany({
      data: { disparo_whatsapp_ativo: false, disparo_whatsapp_connection_id: null },
    });
    for (const id of ids) {
      const connectionId = normalizarConnectionId(conexoesPorCondominio[String(id)]);
      await tx.condominio.update({
        where: { id },
        data: {
          disparo_whatsapp_ativo: true,
          disparo_whatsapp_connection_id: connectionId,
        },
      });
    }
  });

  return {
    ids,
    conexoesPorCondominio: await mapaConexoesDisparoPorCondominio(),
  };
}
