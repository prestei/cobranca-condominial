import { Prisma, PrismaClient } from "@prisma/client";

/**
 * Cliente Prisma singleton.
 * O `globalThis` evita múltiplos pools no hot-reload do Next — não guarda dados de negócio.
 */
const globalForPrisma = globalThis as typeof globalThis & {
  __cobrancaPrisma?: PrismaClient;
  __cobrancaPrismaStamp?: string;
};

type RuntimeModelField = { name?: string };
type RuntimeDataModel = {
  models?: Record<string, { fields?: RuntimeModelField[] }>;
};

/** Assinatura do schema gerado: muda quando campos/modelos entram no client após `prisma generate`. */
function stampSchemaGerado(): string {
  const condominio = Object.keys(Prisma.CondominioScalarFieldEnum ?? {}).sort().join(",");
  const temAcordoModelo = "acordo_modelo_minuta" in Prisma.ModelName;
  return `acordo_modelo_minuta=${temAcordoModelo};condominio=${condominio}`;
}

function clienteTemCampoCondominio(cliente: PrismaClient, campo: string): boolean {
  const runtime = (cliente as PrismaClient & { _runtimeDataModel?: RuntimeDataModel })._runtimeDataModel;
  const fields = runtime?.models?.condominio?.fields;
  return Array.isArray(fields) && fields.some((field) => field.name === campo);
}

function criarPrismaClient() {
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

/**
 * Em dev o hot-reload mantém o singleton; após `prisma migrate`/`generate` o client antigo
 * pode não ter delegates ou campos novos (ex.: `disparo_whatsapp_connection_id`).
 */
function resolverPrismaClient(): PrismaClient {
  const stamp = stampSchemaGerado();
  const emCache = globalForPrisma.__cobrancaPrisma;
  const stampEmCache = globalForPrisma.__cobrancaPrismaStamp;
  const cacheOk =
    emCache &&
    stampEmCache === stamp &&
    "acordo_modelo_minuta" in (emCache as object) &&
    clienteTemCampoCondominio(emCache, "disparo_whatsapp_connection_id");

  if (cacheOk) return emCache;

  if (emCache) void emCache.$disconnect();
  const cliente = criarPrismaClient();
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.__cobrancaPrisma = cliente;
    globalForPrisma.__cobrancaPrismaStamp = stamp;
  }
  return cliente;
}

export const prisma = resolverPrismaClient();

export type { PrismaClient, Prisma } from "@prisma/client";
