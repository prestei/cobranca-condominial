/**
 * Corrige nomes de responsável gravados com rótulo de lote/empreendimento (ex. "Central Park João").
 * Uso: node --import tsx src/server/scripts/corrigir-nomes-responsavel-rotulo-empreendimento.mts
 * Aplicar: ... --apply
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { removerRotuloEmpreendimentoPrefixoNome } from "../services/imports/rotulo-empreendimento-relatorio-pdf.ts";

const aplicar = process.argv.includes("--apply");

function nomePrecisaCorrecao(nome: string): string | null {
  const corrigido = removerRotuloEmpreendimentoPrefixoNome(nome).trim();
  const original = nome.trim();
  if (!corrigido || corrigido === original) return null;
  if (corrigido.length < 3) return null;
  return corrigido;
}

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    console.error("DATABASE_URL não configurada.");
    process.exit(1);
  }

  const prisma = new PrismaClient();
  const candidatos = await prisma.responsavel.findMany({
    where: {
      OR: [
        { nome: { startsWith: "Central Park ", mode: "insensitive" } },
        { nome: { startsWith: "Hyde Park ", mode: "insensitive" } },
      ],
    },
    select: { id: true, nome: true, cpf_cnpj: true, observacoes: true },
    orderBy: { id: "asc" },
  });

  const alteracoes: { id: number; de: string; para: string }[] = [];
  for (const row of candidatos) {
    const para = nomePrecisaCorrecao(row.nome);
    if (para) alteracoes.push({ id: row.id, de: row.nome, para });
  }

  console.log(`Responsáveis a corrigir: ${alteracoes.length}`);
  for (const item of alteracoes.slice(0, 30)) {
    console.log(`  #${item.id}: "${item.de}" → "${item.para}"`);
  }
  if (alteracoes.length > 30) console.log(`  … e mais ${alteracoes.length - 30}`);

  if (!aplicar) {
    console.log("\nSimulação apenas. Repita com --apply para gravar.");
    await prisma.$disconnect();
    return;
  }

  if (alteracoes.length === 0) {
    await prisma.$disconnect();
    return;
  }

  const stamp = new Date().toISOString();
  await prisma.$transaction(async (tx) => {
    for (const item of alteracoes) {
      const atual = await tx.responsavel.findUnique({
        where: { id: item.id },
        select: { observacoes: true },
      });
      const nota = `[${stamp}] Nome ajustado automaticamente: removido rótulo de empreendimento importado do PDF.`;
      const observacoes = [atual?.observacoes?.trim(), nota].filter(Boolean).join("\n");
      await tx.responsavel.update({
        where: { id: item.id },
        data: { nome: item.para, observacoes },
      });
    }
  });

  console.log(`Atualizados: ${alteracoes.length}`);
  await prisma.$disconnect();
}

main().catch((erro) => {
  console.error(erro);
  process.exit(1);
});