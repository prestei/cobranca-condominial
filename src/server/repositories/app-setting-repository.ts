import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@prisma/client";

/** Lê configuração JSON persistida em `configuracao_app`. */
export async function getAppSetting<T = unknown>(key: string): Promise<T | null> {
  const row = await prisma.configuracao_app.findUnique({ where: { chave: key } });
  if (!row) return null;
  return row.valor as T;
}

/** Grava ou atualiza configuração JSON em `configuracao_app`. */
export async function setAppSetting(key: string, value: Prisma.InputJsonValue): Promise<void> {
  await prisma.configuracao_app.upsert({
    where: { chave: key },
    create: { chave: key, valor: value },
    update: { valor: value, atualizado_em: new Date() },
  });
}