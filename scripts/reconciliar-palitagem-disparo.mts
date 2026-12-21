/**
 * Gera palitagem (fila de atendimento + histórico da unidade) para disparos já marcados como enviados.
 *
 * Uso:
 *   npx tsx scripts/reconciliar-palitagem-disparo.mts --unidade 040 --unidade 025
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import { openAssignmentForUnit } from "../src/server/repositories/service-context.ts";
import { criarAtendimentoRegistroDisparoWhatsapp } from "../src/server/services/service-tickets/service.ts";

const prisma = new PrismaClient();

function args(nome: string): string[] {
  const valores: string[] = [];
  for (let i = 0; i < process.argv.length; i += 1) {
    if (process.argv[i] === nome && process.argv[i + 1]) {
      valores.push(process.argv[i + 1]);
    }
  }
  return valores;
}

function payloadManual(payload: Prisma.JsonValue | null): boolean {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  return (payload as Record<string, unknown>).canal === "manual";
}

function usuarioIdPayload(payload: Prisma.JsonValue | null): number | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const raw = (payload as Record<string, unknown>).usuarioId;
  if (typeof raw === "number" && Number.isInteger(raw) && raw > 0) return raw;
  return null;
}

async function atendimentoJaExiste(item: {
  unidade_id: number;
  enviado_em: Date | null;
  payload_resposta: Prisma.JsonValue | null;
}): Promise<boolean> {
  const manual = payloadManual(item.payload_resposta);
  const trecho = manual
    ? "WhatsApp manual a partir do disparo de cobrança"
    : "WhatsApp automático (disparo de cobrança via template Meta)";
  const base = item.enviado_em ?? new Date();
  const inicio = new Date(base.getTime() - 15 * 60 * 1000);
  const fim = new Date(base.getTime() + 15 * 60 * 1000);
  const row = await prisma.atendimento.findFirst({
    where: {
      unidade_id: item.unidade_id,
      assunto: "Disparo de cobrança",
      descricao: { contains: trecho },
      data_hora: { gte: inicio, lte: fim },
    },
    select: { id: true },
  });
  return row != null;
}

async function reconciliarUnidade(unidadeId: number): Promise<boolean> {
  const itens = await prisma.whatsapp_disparo_item.findMany({
    where: { unidade_id: unidadeId, situacao: "enviado" },
    include: { lote: { select: { aprovado_por_usuario_id: true } } },
    orderBy: [{ enviado_em: "desc" }, { id: "desc" }],
    take: 30,
  });
  let registrou = false;
  for (const item of itens) {
    if (await atendimentoJaExiste(item)) continue;
    const origem = payloadManual(item.payload_resposta) ? "manual" : "automatico";
    let usuarioId = usuarioIdPayload(item.payload_resposta) ?? item.lote.aprovado_por_usuario_id;
    if (usuarioId == null) {
      const vigente = await openAssignmentForUnit(unidadeId);
      usuarioId = vigente?.atendenteId ?? null;
    }
    if (usuarioId == null) continue;

    const unidade = await prisma.unidade.findUnique({
      where: { id: item.unidade_id },
      select: { condominio_id: true },
    });
    if (!unidade) continue;

    const intro =
      origem === "manual"
        ? "WhatsApp manual a partir do disparo de cobrança."
        : "WhatsApp automático (disparo de cobrança via template Meta).";
    const condominio = item.nome_condominio?.trim() ?? "";
    const rotulo = item.rotulo_unidade?.trim() || "unidade";
    const referencia = item.referencia_debito?.trim() ?? "";
    const descricao = [
      intro,
      condominio ? `Condomínio ${condominio}.` : "",
      `Unidade ${rotulo}.`,
      referencia ? `Referência ${referencia}.` : "",
    ]
      .filter(Boolean)
      .join(" ");

    let autor = usuarioId;
    if (origem === "automatico") {
      const vigente = await openAssignmentForUnit(item.unidade_id);
      if (vigente?.atendenteId) autor = vigente.atendenteId;
    }

    await criarAtendimentoRegistroDisparoWhatsapp(
      autor,
      {
        condominioId: unidade.condominio_id,
        unidadeId: item.unidade_id,
        responsavelId: null,
        canal: "WhatsApp",
        respondeu: "Não",
        status: "Pendente",
        assunto: "Disparo de cobrança",
        descricao,
      },
      { dataHora: item.enviado_em?.toISOString() },
    );
    registrou = true;
  }
  return registrou;
}

async function main() {
  const unidadesArg = args("--unidade");
  if (unidadesArg.length === 0) {
    console.error("Informe --unidade <identificação> (pode repetir).");
    process.exit(1);
  }

  for (const rotulo of unidadesArg) {
    const unidade = await prisma.unidade.findFirst({
      where: { identificacao: rotulo.trim() },
      select: { id: true, identificacao: true },
    });
    if (!unidade) {
      console.warn(`Unidade "${rotulo}" não encontrada.`);
      continue;
    }
    const enviados = await prisma.whatsapp_disparo_item.count({
      where: { unidade_id: unidade.id, situacao: "enviado" },
    });
    if (enviados === 0) {
      console.warn(
        `${unidade.identificacao} (id ${unidade.id}): nenhum disparo com situacao=enviado no banco.`,
      );
      continue;
    }
    const ok = await reconciliarUnidade(unidade.id);
    console.log(
      ok
        ? `${unidade.identificacao}: palitagem registrada.`
        : `${unidade.identificacao}: nada criado (já existia ou sem autor).`,
    );
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());