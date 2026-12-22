/**
 * Reverte envio manual registrado por engano (ex.: clique no WhatsApp sem enviar).
 *
 * Uso:
 *   npx tsx scripts/reverter-disparo-manual-unidade.mts --item-id 123 --usuario-id 1
 *   npx tsx scripts/reverter-disparo-manual-unidade.mts --unidade 056 --usuario-id 1
 */
import { PrismaClient } from "@prisma/client";
import { reverterEnvioManualDisparoWhatsapp } from "../src/server/services/integracao-whatsapp/servico-disparo.ts";

const prisma = new PrismaClient();

function arg(nome: string): string | undefined {
  const idx = process.argv.indexOf(nome);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

async function resolverItemId(): Promise<number> {
  const itemIdRaw = arg("--item-id");
  if (itemIdRaw) {
    const id = Number(itemIdRaw);
    if (!Number.isInteger(id) || id <= 0) throw new Error("--item-id inválido");
    return id;
  }

  const unidadeArg = arg("--unidade")?.trim();
  const usuarioId = Number(arg("--usuario-id"));
  if (!unidadeArg) throw new Error("Informe --item-id ou --unidade");
  if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
    throw new Error("Informe --usuario-id (autor da auditoria)");
  }

  const candidatos = await prisma.whatsapp_disparo_item.findMany({
    where: {
      situacao: "enviado",
      OR: [
        { rotulo_unidade: { contains: unidadeArg } },
        { nome_titular: { contains: unidadeArg, mode: "insensitive" } },
      ],
    },
    orderBy: { enviado_em: "desc" },
    take: 20,
  });

  const manual = candidatos.filter(
    (row) =>
      row.payload_resposta &&
      typeof row.payload_resposta === "object" &&
      !Array.isArray(row.payload_resposta) &&
      (row.payload_resposta as Record<string, unknown>).canal === "manual",
  );

  if (manual.length === 0) {
    throw new Error(`Nenhum envio manual enviado encontrado para unidade ${unidadeArg}`);
  }
  if (manual.length > 1) {
    console.log(
      "Vários itens encontrados; usando o mais recente:",
      manual.map((m) => ({ id: m.id, rotulo: m.rotulo_unidade, enviado_em: m.enviado_em })),
    );
  }
  return manual[0]!.id;
}

async function main() {
  const usuarioId = Number(arg("--usuario-id"));
  if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
    throw new Error("Informe --usuario-id (autor da auditoria)");
  }
  const itemId = await resolverItemId();
  await reverterEnvioManualDisparoWhatsapp(itemId, { usuarioId });
  console.log(`Envio manual revertido para o item ${itemId}.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());