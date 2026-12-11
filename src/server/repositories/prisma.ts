import { PrismaClient } from "@prisma/client";

/**
 * Cliente Prisma singleton.
 * O `globalThis` evita múltiplos pools no hot-reload do Next — não guarda dados de negócio.
 */
const globalForPrisma = globalThis as typeof globalThis & {
  __cobrancaPrisma?: PrismaClient;
};

function criarPrismaClient() {
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

/** Em dev o hot-reload mantém o singleton; após `prisma migrate`/`generate` o client antigo pode não ter delegates novos. */
function resolverPrismaClient(): PrismaClient {
  const emCache = globalForPrisma.__cobrancaPrisma;
  if (emCache && "acordo_modelo_minuta" in (emCache as object)) return emCache;

  if (emCache) void (emCache as PrismaClient).$disconnect();
  const cliente = criarPrismaClient();
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.__cobrancaPrisma = cliente;
  }
  return cliente;
}

export const prisma = resolverPrismaClient();

export type { PrismaClient, Prisma } from "@prisma/client";
