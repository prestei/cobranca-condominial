/**
 * Gera palitagem (fila de atendimento + histórico da unidade) e histórico de envio para disparos.
 *
 * Uso:
 *   npx tsx scripts/reconciliar-palitagem-disparo.mts --unidade 040 --unidade 025 --condominio-id 1
 *   npx tsx scripts/reconciliar-palitagem-disparo.mts --unidade 040 --retroativo --condominio-id 1
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import { openAssignmentForUnit } from "../src/server/repositories/service-context.ts";
import { criarAtendimentoRegistroDisparoWhatsapp } from "../src/server/services/service-tickets/service.ts";

const prisma = new PrismaClient();
const ASSUNTO_PALITAGEM = "Disparo de cobrança";

function args(nome: string): string[] {
  const valores: string[] = [];
  for (let i = 0; i < process.argv.length; i += 1) {
    if (process.argv[i] === nome && process.argv[i + 1]) {
      valores.push(process.argv[i + 1]);
    }
  }
  return valores;
}

function flag(nome: string): boolean {
  return process.argv.includes(nome);
}

function arg(nome: string): string | undefined {
  const idx = process.argv.indexOf(nome);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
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

function trechoDescricao(manual: boolean) {
  return manual
    ? "WhatsApp manual a partir do disparo de cobrança"
    : "WhatsApp automático (disparo de cobrança via template Meta)";
}

async function atendimentoJaExiste(
  unidadeId: number,
  momento: Date | null,
  payload: Prisma.JsonValue | null,
): Promise<boolean> {
  const manual = payloadManual(payload);
  const trecho = trechoDescricao(manual);
  const base = momento ?? new Date();
  const inicio = new Date(base.getTime() - 15 * 60 * 1000);
  const fim = new Date(base.getTime() + 15 * 60 * 1000);
  const row = await prisma.atendimento.findFirst({
    where: {
      unidade_id: unidadeId,
      canal: "WhatsApp",
      descricao: { contains: trecho },
      data_hora: { gte: inicio, lte: fim },
    },
    select: { id: true },
  });
  return row != null;
}

async function criarPalitagemDeItem(item: {
  unidade_id: number;
  nome_condominio: string | null;
  rotulo_unidade: string | null;
  referencia_debito: string | null;
  enviado_em: Date | null;
  payload_resposta: Prisma.JsonValue | null;
  lote: { aprovado_por_usuario_id: number | null };
}) {
  const origem = payloadManual(item.payload_resposta) ? "manual" : "automatico";
  let usuarioId = usuarioIdPayload(item.payload_resposta) ?? item.lote.aprovado_por_usuario_id;
  if (usuarioId == null) {
    const vigente = await openAssignmentForUnit(item.unidade_id);
    usuarioId = vigente?.atendenteId ?? null;
  }
  if (usuarioId == null) return false;

  const unidade = await prisma.unidade.findUnique({
    where: { id: item.unidade_id },
    select: { condominio_id: true },
  });
  if (!unidade) return false;

  const intro =
    origem === "manual"
      ? "WhatsApp manual a partir do disparo de cobrança."
      : "WhatsApp automático (disparo de cobrança via template Meta).";
  const condominio = item.nome_condominio?.trim() ?? "";
  const rotulo = item.rotulo_unidade?.trim() || "unidade";
  const referencia = item.referencia_debito?.trim() ?? "";
  const descricao = [intro, condominio ? `Condomínio ${condominio}.` : "", `Unidade ${rotulo}.`, referencia ? `Referência ${referencia}.` : ""]
    .filter(Boolean)
    .join(" ");

  let autor = usuarioId;
  if (origem === "automatico") {
    const vigente = await openAssignmentForUnit(item.unidade_id);
    if (vigente?.atendenteId) autor = vigente.atendenteId;
  }

  const dataHora = item.enviado_em?.toISOString();
  await criarAtendimentoRegistroDisparoWhatsapp(
    autor,
    {
      condominioId: unidade.condominio_id,
      unidadeId: item.unidade_id,
      responsavelId: null,
      canal: "WhatsApp",
      respondeu: "Não",
      status: "Pendente",
      assunto: ASSUNTO_PALITAGEM,
      descricao,
      dataProximaAcao: dataHora ?? "",
    },
    { dataHora },
  );
  return true;
}

async function reconciliarUnidade(unidadeId: number): Promise<boolean> {
  let registrou = false;
  const itens = await prisma.whatsapp_disparo_item.findMany({
    where: { unidade_id: unidadeId, situacao: "enviado" },
    include: { lote: { select: { aprovado_por_usuario_id: true } } },
    orderBy: [{ enviado_em: "desc" }, { id: "desc" }],
    take: 30,
  });
  for (const item of itens) {
    if (await atendimentoJaExiste(item.unidade_id, item.enviado_em, item.payload_resposta)) continue;
    if (await criarPalitagemDeItem(item)) registrou = true;
  }

  const registros = await prisma.whatsapp_disparo_envio_registro.findMany({
    where: { unidade_id: unidadeId, situacao: "enviado" },
    orderBy: { registrado_em: "desc" },
    take: 30,
  });
  for (const registro of registros) {
    const momento = registro.registrado_em;
    if (await atendimentoJaExiste(unidadeId, momento, null)) continue;
    let itemRow = registro.item_id
      ? await prisma.whatsapp_disparo_item.findUnique({
          where: { id: registro.item_id },
          include: { lote: { select: { aprovado_por_usuario_id: true } } },
        })
      : null;
    if (!itemRow) {
      itemRow = {
        unidade_id: registro.unidade_id,
        nome_condominio: registro.nome_condominio,
        rotulo_unidade: registro.rotulo_unidade,
        referencia_debito: registro.referencia_debito,
        enviado_em: momento,
        payload_resposta: null,
        lote: { aprovado_por_usuario_id: null },
      } as (typeof itens)[number];
    }
    if (await criarPalitagemDeItem(itemRow)) registrou = true;
  }
  return registrou;
}

async function retroativoUnidade(unidadeId: number): Promise<{ ok: boolean; motivo?: string }> {
  if (await reconciliarUnidade(unidadeId)) return { ok: true };

  const temEnvio =
    (await prisma.whatsapp_disparo_item.count({ where: { unidade_id: unidadeId, situacao: "enviado" } })) +
    (await prisma.whatsapp_disparo_envio_registro.count({ where: { unidade_id: unidadeId, situacao: "enviado" } }));
  if (temEnvio > 0) return { ok: false, motivo: "envio_sem_autor_palitagem" };

  const unidade = await prisma.unidade.findUnique({
    where: { id: unidadeId },
    include: { condominio: { select: { nome: true } } },
  });
  if (!unidade) return { ok: false, motivo: "unidade_nao_encontrada" };

  const debito = await prisma.debito.findFirst({
    where: { unidade_id: unidadeId, situacao_operacional: "Em aberto" },
    orderBy: { data_vencimento: "asc" },
  });
  if (!debito) return { ok: false, motivo: "sem_debito" };

  const vigente = await openAssignmentForUnit(unidadeId);
  const usuarioId = vigente?.atendenteId ?? null;
  if (usuarioId == null) return { ok: false, motivo: "sem_atendente_carteira" };

  const agora = new Date();
  const chave = `whatsapp_disparo:${unidadeId}:${debito.id}:60:prazo`;
  const lote = await prisma.whatsapp_disparo_lote.create({
    data: { situacao: "concluido", aprovado_por_usuario_id: usuarioId, aprovado_em: agora },
  });

  const payloadResposta = { canal: "manual", usuarioId, retroativo: true } as Prisma.InputJsonValue;
  const dadosItem = {
    lote_id: lote.id,
    unidade_id: unidadeId,
    debito_id: debito.id,
    telefone: "0000000000",
    incluido: true,
    situacao: "enviado" as const,
    erro: null,
    enviado_em: agora,
    payload_resposta: payloadResposta,
    nome_condominio: unidade.condominio.nome,
    rotulo_unidade: unidade.identificacao,
    referencia_debito: debito.referencia,
    dias_atraso: 103,
  };

  const item = await prisma.whatsapp_disparo_item.upsert({
    where: { chave_idempotencia: chave },
    create: { ...dadosItem, chave_idempotencia: chave },
    update: dadosItem,
  });

  try {
    await prisma.whatsapp_disparo_envio_registro.create({
      data: {
        chave_idempotencia: chave,
        item_id: item.id,
        lote_id: lote.id,
        unidade_id: unidadeId,
        debito_id: debito.id,
        telefone: item.telefone,
        situacao: "enviado",
        erro: null,
        registrado_em: agora,
        nome_condominio: item.nome_condominio,
        rotulo_unidade: item.rotulo_unidade,
        dias_atraso: item.dias_atraso,
        referencia_debito: item.referencia_debito,
      },
    });
  } catch {
  /* pode já existir */
  }

  await criarPalitagemDeItem({
    ...item,
    lote: { aprovado_por_usuario_id: usuarioId },
  });
  return { ok: true };
}

async function main() {
  const unidadesArg = args("--unidade");
  if (unidadesArg.length === 0) {
    console.error("Informe --unidade <identificação> (pode repetir).");
    process.exit(1);
  }

  const retroativo = flag("--retroativo");
  const condominioIdRaw = arg("--condominio-id");
  const condominioId =
    condominioIdRaw != null && /^\d+$/.test(condominioIdRaw) ? Number(condominioIdRaw) : undefined;

  for (const rotulo of unidadesArg) {
    const unidade = await prisma.unidade.findFirst({
      where: {
        identificacao: rotulo.trim(),
        ...(condominioId != null ? { condominio_id: condominioId } : {}),
      },
      select: { id: true, identificacao: true },
    });
    if (!unidade) {
      console.warn(`Unidade "${rotulo}" não encontrada.`);
      continue;
    }

    if (retroativo) {
      const ret = await retroativoUnidade(unidade.id);
      console.log(
        ret.ok
          ? `${unidade.identificacao}: envio e palitagem registrados (retroativo).`
          : `${unidade.identificacao}: retroativo não aplicado (${ret.motivo ?? "?"}).`,
      );
      continue;
    }

    const enviados = await prisma.whatsapp_disparo_item.count({
      where: { unidade_id: unidade.id, situacao: "enviado" },
    });
    const historico = await prisma.whatsapp_disparo_envio_registro.count({
      where: { unidade_id: unidade.id, situacao: "enviado" },
    });
    if (enviados === 0 && historico === 0) {
      console.warn(
        `${unidade.identificacao} (id ${unidade.id}): sem envio no banco — use --retroativo se a mensagem já saiu.`,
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