import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@prisma/client";

type PgClient = Prisma.TransactionClient | typeof prisma;

/** Tabelas com SERIAL `id` preenchido via upsert/createMany com ID explícito. */
export const OPERATIONAL_INCREMENT_TABLES = [
  "cargo",
  "usuario",
  "condominio",
  "unidade",
  "responsavel",
  "unidade_responsavel",
  "debito",
  "importacao",
  "log_auditoria",
  "atribuicao_cobranca",
  "notificacao_interna",
  "falha_notificacao",
] as const;

export type OperationalIncrementTable = (typeof OPERATIONAL_INCREMENT_TABLES)[number];

function pgSerialSequenceName(table: OperationalIncrementTable): string {
  return `${table}_id_seq`;
}

/** Garante sequence + DEFAULT em ambientes legados (001_schema sem SERIAL). */
export async function ensurePgAutoIncrementSequence(
  client: PgClient,
  table: OperationalIncrementTable,
  column = "id",
): Promise<void> {
  const seqName = pgSerialSequenceName(table);

  const rows = await client.$queryRawUnsafe<Array<{ seq: string | null }>>(
    `SELECT pg_get_serial_sequence($1, $2) AS seq`,
    table,
    column,
  );
  if (rows[0]?.seq) return;

  await client.$executeRawUnsafe(`CREATE SEQUENCE IF NOT EXISTS ${seqName}`);
  await client.$executeRawUnsafe(`ALTER SEQUENCE ${seqName} OWNED BY ${table}.${column}`);
  await client.$executeRawUnsafe(
    `SELECT setval('${seqName}', GREATEST(COALESCE((SELECT MAX(${column}) FROM ${table}), 1), 1))`,
  );
  await client.$executeRawUnsafe(
    `ALTER TABLE ${table} ALTER COLUMN ${column} SET DEFAULT nextval('${seqName}')`,
  );
}

/** Alinha a sequence SERIAL ao MAX(id) atual (evita P2002 em inserts autoincrement). */
export async function bumpPgAutoIncrementSequence(
  client: PgClient,
  table: OperationalIncrementTable,
  column = "id",
): Promise<void> {
  await ensurePgAutoIncrementSequence(client, table, column);
  await client.$executeRawUnsafe(
    `SELECT setval(
       pg_get_serial_sequence($1, $2),
       GREATEST(COALESCE((SELECT MAX(${column}) FROM ${table}), 1), 1),
       true
     )`,
    table,
    column,
  );
}

export async function bumpOperationalAutoIncrementSequences(client: PgClient = prisma): Promise<void> {
  for (const table of OPERATIONAL_INCREMENT_TABLES) {
    await bumpPgAutoIncrementSequence(client, table);
  }
}