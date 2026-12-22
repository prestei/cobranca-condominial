#!/usr/bin/env node
/**
 * Apaga todos os registros das tabelas do app, mantém o schema e `_prisma_migrations`.
 * Depois roda o seed de fábrica (cargos, colaboradores iniciais, minuta padrão).
 *
 * Não use `prisma migrate reset` para isso — ele recria o banco inteiro.
 *
 * Uso:
 *   CONFIRMAR_LIMPAR_DADOS=sim npm run db:limpar-dados
 */
import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function truncarDadosOperacionais() {
  await prisma.$executeRawUnsafe(`
DO $$
DECLARE
  tabelas text;
BEGIN
  SELECT string_agg(format('%I.%I', schemaname, tablename), ', ')
  INTO tabelas
  FROM pg_tables
  WHERE schemaname = 'public'
    AND tablename <> '_prisma_migrations';

  IF tabelas IS NOT NULL THEN
    EXECUTE 'TRUNCATE TABLE ' || tabelas || ' RESTART IDENTITY CASCADE';
  END IF;
END $$;
`);
}

async function main() {
  if (process.env.CONFIRMAR_LIMPAR_DADOS !== "sim") {
    console.error(
      "Aborte: defina CONFIRMAR_LIMPAR_DADOS=sim para apagar todos os dados (schema permanece).\n" +
        "Ex.: CONFIRMAR_LIMPAR_DADOS=sim npm run db:limpar-dados",
    );
    process.exit(1);
  }

  console.log("==> Truncando tabelas (schema e migrations preservados)…");
  await truncarDadosOperacionais();

  console.log("==> Seed de fábrica…");
  const seed = spawnSync("npx", ["prisma", "db", "seed"], {
    stdio: "inherit",
    env: process.env,
    shell: false,
  });
  if (seed.status !== 0) {
    process.exit(seed.status ?? 1);
  }

  console.log("==> Banco sem dados operacionais; identidade inicial restaurada pelo seed.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());