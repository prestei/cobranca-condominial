import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { loadFullOperationalCadastros } from "@/lib/db/cadastros-scope";
import { listarCandidatosDisparoWhatsapp } from "@/lib/integracao-whatsapp/elegibilidade";
import { montarComponentsMeta } from "@/lib/integracao-whatsapp/montar-variaveis";
import {
  enviarMensagensIntegracaoWhatsapp,
  integracaoWhatsappConfigurada,
  listarTemplatesIntegracaoWhatsapp,
} from "@/lib/integracao-whatsapp/client";
import {
  obterConfigDisparoWhatsappMemoria,
  parseDisparoWhatsappConfig,
  salvarConfigDisparoWhatsapp,
  type DisparoWhatsappConfig,
} from "@/lib/integracao-whatsapp/config";
import { digitosTelefone } from "@/lib/telefone";

export type LoteDisparoStatus = "em_revisao" | "enviando" | "concluido" | "cancelado";
export type ItemDisparoStatus = "pendente_revisao" | "enviado" | "falha" | "excluido";

export class IntegracaoWhatsappServiceError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "IntegracaoWhatsappServiceError";
  }
}

function mapItem(row: {
  id: number;
  loteId: number;
  unitId: number;
  debtId: number;
  phone: string;
  included: boolean;
  status: string;
  idempotencyKey: string;
  error: string | null;
  sentAt: Date | null;
  titularName: string | null;
  condominiumName: string | null;
  unitLabel: string | null;
  elapsedDays: number | null;
  debtReference: string | null;
  templateVariables: unknown;
}) {
  return {
    id: row.id,
    loteId: row.loteId,
    unidadeId: row.unitId,
    debitoId: row.debtId,
    telefone: row.phone,
    incluido: row.included,
    status: row.status,
    chaveIdempotencia: row.idempotencyKey,
    erro: row.error,
    enviadoEm: row.sentAt?.toISOString() ?? null,
    nomeTitular: row.titularName ?? "",
    nomeCondominio: row.condominiumName ?? "",
    rotuloUnidade: row.unitLabel ?? "",
    diasAtraso: row.elapsedDays ?? 0,
    referenciaDebito: row.debtReference ?? "",
    variaveisTemplate: row.templateVariables ?? {},
  };
}

export async function obterPainelDisparoWhatsapp() {
  const config = obterConfigDisparoWhatsappMemoria();
  const lote = await prisma.whatsappDisparoLote.findFirst({
    where: { status: "em_revisao" },
    orderBy: { generatedAt: "desc" },
    include: { items: { orderBy: { elapsedDays: "desc" } } },
  });

  return {
    config,
    integracaoConfigurada: integracaoWhatsappConfigurada(),
    lote: lote
      ? {
          id: lote.id,
          status: lote.status,
          geradoEm: lote.generatedAt.toISOString(),
          itens: lote.items.map(mapItem),
        }
      : null,
  };
}

async function obterOuCriarLoteEmRevisao() {
  const existente = await prisma.whatsappDisparoLote.findFirst({
    where: { status: "em_revisao" },
    orderBy: { generatedAt: "desc" },
  });
  if (existente) return existente;
  return prisma.whatsappDisparoLote.create({
    data: { status: "em_revisao" },
  });
}

export async function sincronizarCandidatosDisparoWhatsapp() {
  const config = obterConfigDisparoWhatsappMemoria();
  if (!config.ativo) {
    return { atualizados: 0, motivo: "desativado" as const };
  }

  const cadastros = await loadFullOperationalCadastros();
  const candidatos = listarCandidatosDisparoWhatsapp(
    cadastros,
    undefined,
    config.condominiosAtivos,
  );
  const chavesElegiveis = new Set(candidatos.map((item) => item.idempotencyKey));

  const enviados = await prisma.whatsappDisparoItem.findMany({
    where: { status: "enviado", idempotencyKey: { in: [...chavesElegiveis] } },
    select: { idempotencyKey: true },
  });
  const jaEnviados = new Set(enviados.map((row) => row.idempotencyKey));

  const lote = await obterOuCriarLoteEmRevisao();
  let atualizados = 0;

  for (const candidato of candidatos) {
    if (jaEnviados.has(candidato.idempotencyKey)) continue;

    const existente = await prisma.whatsappDisparoItem.findUnique({
      where: { idempotencyKey: candidato.idempotencyKey },
    });

    if (existente) {
      if (existente.status === "enviado") continue;
      await prisma.whatsappDisparoItem.update({
        where: { id: existente.id },
        data: {
          loteId: lote.id,
          unitId: candidato.unidadeId,
          debtId: candidato.debitoId,
          phone: candidato.telefone,
          status: existente.included ? "pendente_revisao" : existente.status,
          titularName: candidato.titularName,
          condominiumName: candidato.condominiumName,
          unitLabel: candidato.unitLabel,
          elapsedDays: candidato.elapsedDays,
          debtReference: candidato.debtReference,
          templateVariables: candidato.templateVariables,
          error: null,
        },
      });
      atualizados += 1;
      continue;
    }

    await prisma.whatsappDisparoItem.create({
      data: {
        loteId: lote.id,
        unitId: candidato.unidadeId,
        debtId: candidato.debitoId,
        phone: candidato.telefone,
        included: true,
        status: "pendente_revisao",
        idempotencyKey: candidato.idempotencyKey,
        titularName: candidato.titularName,
        condominiumName: candidato.condominiumName,
        unitLabel: candidato.unitLabel,
        elapsedDays: candidato.elapsedDays,
        debtReference: candidato.debtReference,
        templateVariables: candidato.templateVariables,
      },
    });
    atualizados += 1;
  }

  const itensLote = await prisma.whatsappDisparoItem.findMany({
    where: { loteId: lote.id, status: "pendente_revisao" },
    select: { id: true, idempotencyKey: true },
  });
  for (const item of itensLote) {
    if (!chavesElegiveis.has(item.idempotencyKey)) {
      await prisma.whatsappDisparoItem.update({
        where: { id: item.id },
        data: { status: "excluido", included: false },
      });
    }
  }

  return { atualizados, loteId: lote.id };
}

function normalizarTextoTemplate(texto: string) {
  return texto.replace(/\s+/g, " ").trim();
}

async function resolverTemplateMetaPeloTexto(mensagem: string) {
  const alvo = normalizarTextoTemplate(mensagem);
  if (!alvo) return null;
  const templates = await listarTemplatesIntegracaoWhatsapp();
  return templates.find((item) => normalizarTextoTemplate(item.body) === alvo) ?? null;
}

export async function atualizarConfigDisparoWhatsapp(patch: Partial<DisparoWhatsappConfig>) {
  const atual = obterConfigDisparoWhatsappMemoria();
  const merged = { ...atual, ...patch };
  if (patch.condominiosAtivos !== undefined) {
    merged.ativo = merged.condominiosAtivos.length > 0;
  }
  if (patch.mensagem !== undefined) {
    const texto = patch.mensagem.trim();
    if (!texto) {
      merged.templateName = "";
    } else if (integracaoWhatsappConfigurada()) {
      const template = await resolverTemplateMetaPeloTexto(texto);
      if (!template) {
        throw new IntegracaoWhatsappServiceError(
          "Nenhum template aprovado na Meta corresponde a esta mensagem. Use o texto exato do template.",
          400,
        );
      }
      merged.templateName = template.name;
      merged.languageCode = template.language.trim() || merged.languageCode;
    }
  }
  return salvarConfigDisparoWhatsapp(parseDisparoWhatsappConfig(merged));
}

export async function atualizarItensDisparoWhatsapp(
  updates: Array<{ id: number; incluido?: boolean; telefone?: string }>,
) {
  const lote = await prisma.whatsappDisparoLote.findFirst({
    where: { status: "em_revisao" },
    orderBy: { generatedAt: "desc" },
  });
  if (!lote) throw new IntegracaoWhatsappServiceError("Não há lote em revisão.", 404);

  for (const patch of updates) {
    let telefone: string | undefined;
    if (patch.telefone !== undefined) {
      telefone = digitosTelefone(patch.telefone);
      if (telefone.length < 10) {
        throw new IntegracaoWhatsappServiceError("Telefone inválido.", 400);
      }
    }
    await prisma.whatsappDisparoItem.updateMany({
      where: { id: patch.id, loteId: lote.id, status: "pendente_revisao" },
      data: {
        ...(patch.incluido !== undefined ? { included: patch.incluido } : {}),
        ...(telefone !== undefined ? { phone: telefone } : {}),
      },
    });
  }

  return obterPainelDisparoWhatsapp();
}

export async function cancelarLoteDisparoWhatsapp() {
  const lote = await prisma.whatsappDisparoLote.findFirst({
    where: { status: "em_revisao" },
    orderBy: { generatedAt: "desc" },
  });
  if (!lote) return null;
  await prisma.$transaction([
    prisma.whatsappDisparoItem.updateMany({
      where: { loteId: lote.id, status: "pendente_revisao" },
      data: { status: "excluido", included: false },
    }),
    prisma.whatsappDisparoLote.update({
      where: { id: lote.id },
      data: { status: "cancelado" },
    }),
  ]);
  return lote.id;
}

export async function aprovarEnvioDisparoWhatsapp(userId: number) {
  const config = obterConfigDisparoWhatsappMemoria();
  if (!config.mensagem.trim() || !config.templateName.trim()) {
    throw new IntegracaoWhatsappServiceError("Configure a mensagem do disparo antes de enviar.", 400);
  }
  if (!integracaoWhatsappConfigurada()) {
    throw new IntegracaoWhatsappServiceError("Integração com o assistente WhatsApp não configurada.", 503);
  }

  const lote = await prisma.whatsappDisparoLote.findFirst({
    where: { status: "em_revisao" },
    orderBy: { generatedAt: "desc" },
    include: {
      items: {
        where: { included: true, status: "pendente_revisao" },
        orderBy: { id: "asc" },
      },
    },
  });
  if (!lote || lote.items.length === 0) {
    throw new IntegracaoWhatsappServiceError("Nenhum destino selecionado para envio.", 400);
  }

  await prisma.whatsappDisparoLote.update({
    where: { id: lote.id },
    data: { status: "enviando", approvedByUserId: userId, approvedAt: new Date() },
  });

  const payload = lote.items.map((item) => {
    const vars =
      item.templateVariables && typeof item.templateVariables === "object"
        ? (item.templateVariables as Record<string, string>)
        : {};
    return {
      externalId: String(item.id),
      phone: item.phone,
      templateName: config.templateName,
      languageCode: config.languageCode,
      components: montarComponentsMeta(config.variaveisOrdem, vars),
    };
  });

  let results: Array<{ externalId: string; ok: boolean; error?: string }> = [];
  try {
    const resposta = await enviarMensagensIntegracaoWhatsapp(payload);
    results = resposta.results ?? [];
  } catch (error) {
    await prisma.whatsappDisparoLote.update({
      where: { id: lote.id },
      data: { status: "em_revisao", approvedByUserId: null, approvedAt: null },
    });
    const code = error instanceof Error ? error.message : "send_failed";
    throw new IntegracaoWhatsappServiceError(
      code === "whatsapp_official_disconnected"
        ? "WhatsApp oficial desconectado no assistente."
        : "Falha ao enviar mensagens pelo assistente.",
      code === "integracao_whatsapp_nao_configurada" ? 503 : 502,
    );
  }

  const porId = new Map(results.map((row) => [row.externalId, row]));
  const agora = new Date();

  for (const item of lote.items) {
    const resultado = porId.get(String(item.id));
    const ok = resultado?.ok === true;
    await prisma.whatsappDisparoItem.update({
      where: { id: item.id },
      data: {
        status: ok ? "enviado" : "falha",
        error: ok ? null : resultado?.error ?? "send_failed",
        sentAt: ok ? agora : null,
        responsePayload: resultado ? (resultado as Prisma.InputJsonValue) : undefined,
      },
    });
  }

  await prisma.whatsappDisparoLote.update({
    where: { id: lote.id },
    data: { status: "concluido" },
  });

  const enviados = results.filter((row) => row.ok).length;
  const falhas = results.length - enviados;
  return { loteId: lote.id, enviados, falhas };
}