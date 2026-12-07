import { Prisma } from "@prisma/client";

/** Mensagem amigável quando o PostgreSQL não tem colunas/tabelas esperadas pelo Prisma Client. */
export function mensagemErroSchemaDesatualizado(error: unknown): string | null {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2022"
  ) {
    return "O banco de dados está desatualizado em relação ao sistema. Execute as migrations (npm run db:migrate) e tente novamente.";
  }
  return null;
}