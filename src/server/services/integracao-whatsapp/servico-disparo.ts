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
  solicitarAprovacaoTemplateIntegracaoWhatsapp,
} from "@/lib/integracao-whatsapp/client";
import {
  PROCESSO_DISPARO_USADO_NA_FILA,
  definirMensagemProcessoDisparo,
  obterConfigDisparoWhatsappMemoria,
  obterMensagemProcessoDisparo,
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

function statusTemplateAprovado(status: string) {
  const valor = status.trim().toUpperCase();
  return valor === "APPROVED" || valor === "ACTIVE";
}

function statusTemplateEmAprovacao(status: string) {
  const valor = status.trim().toUpperCase();
  return valor === "PENDING" || valor === "IN_APPEAL";
}

function gerarNomeTemplateDisparo(processoId: string) {
  const sufixo = Date.now().toString(36);
  const base = processoId.replace(/[^a-z0-9_]/gi, "_").toLowerCase() || "disparo";
  return `${base}_${sufixo}`.slice(0, 512);
}

function patchSincronizacaoMetaProcesso(
  mensagemProc: ReturnType<typeof obterMensagemProcessoDisparo>,
  templates: Awaited<ReturnType<typeof listarTemplatesIntegracaoWhatsapp>>,
): Partial<ReturnType<typeof obterMensagemProcessoDisparo>> | null {
  if (mensagemProc.mensagemStatus !== "em_aprovacao" && mensagemProc.templateName.trim()) {
    const atual = templates.find((item) => item.name === mensagemProc.templateName);
    if (atual && statusTemplateEmAprovacao(atual.status)) {
      return { mensagemStatus: "em_aprovacao" };
    }
    return null;
  }
  if (mensagemProc.mensagemStatus !== "em_aprovacao") return null;

  const alvo = normalizarTextoTemplate(mensagemProc.mensagem);
  const porNome = mensagemProc.templateName
    ? templates.find((item) => item.name === mensagemProc.templateName)
    : null;
  const porTexto = templates.find((item) => normalizarTextoTemplate(item.body) === alvo);
  const template = porNome ?? porTexto;
  if (!template) return null;

  if (statusTemplateAprovado(template.status)) {
    return {
      mensagem: template.body,
      templateName: template.name,
      mensagemStatus: "aprovada",
    };
  }
  if (statusTemplateEmAprovacao(template.status)) {
    return { templateName: template.name, mensagemStatus: "em_aprovacao" };
  }
  return null;
}

async function sincronizarStatusMensagemComMeta(config: DisparoWhatsappConfig): Promise<DisparoWhatsappConfig> {
  if (!integracaoWhatsappConfigurada()) return config;

  const aguardandoMeta = Object.keys(config.mensagensPorProcesso).some((processoId) => {
    return obterMensagemProcessoDisparo(config, processoId).mensagemStatus === "em_aprovacao";
  });
  if (!aguardandoMeta) return config;

  let templates: Awaited<ReturnType<typeof listarTemplatesIntegracaoWhatsapp>>;
  try {
    templates = await listarTemplatesIntegracaoWhatsapp();
  } catch (error) {
    console.warn(
      "[whatsapp-disparo] Sincronização de templates ignorada:",
      error instanceof Error ? error.message : error,
    );
    return config;
  }

  let atual = config;
  let mudou = false;

  for (const processoId of Object.keys(atual.mensagensPorProcesso)) {
    const mensagemProc = obterMensagemProcessoDisparo(atual, processoId);
    if (mensagemProc.mensagemStatus !== "em_aprovacao") continue;
    const patch = patchSincronizacaoMetaProcesso(mensagemProc, templates);
    if (!patch) continue;
    atual = definirMensagemProcessoDisparo(atual, processoId, patch);
    mudou = true;
  }

  if (mudou) return salvarConfigDisparoWhatsapp(atual);
  return config;
}

export async function obterPainelDisparoWhatsapp() {
  let config = obterConfigDisparoWhatsappMemoria();
  try {
    config = await sincronizarStatusMensagemComMeta(config);
  } catch (error) {
    console.warn(
      "[whatsapp-disparo] Falha ao sincronizar mensagens com a Meta:",
      error instanceof Error ? error.message : error,
    );
  }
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
  return (
    templates.find(
      (item) => statusTemplateAprovado(item.status) && normalizarTextoTemplate(item.body) === alvo,
    ) ?? null
  );
}

export type AtualizarConfigDisparoWhatsappPatch = Partial<DisparoWhatsappConfig> & {
  /** Processo cuja mensagem está sendo salva (não altera qual mensagem a fila usa). */
  processoEdicaoMensagem?: string;
};

export async function atualizarConfigDisparoWhatsapp(patch: AtualizarConfigDisparoWhatsappPatch) {
  let atual = parseDisparoWhatsappConfig(obterConfigDisparoWhatsappMemoria());
  const processoId =
    patch.processoEdicaoMensagem?.trim() ||
    (typeof patch.processoMensagemAtivo === "string" ? patch.processoMensagemAtivo.trim() : "") ||
    PROCESSO_DISPARO_USADO_NA_FILA;
  const mensagemAtual = obterMensagemProcessoDisparo(atual, processoId);

  if (patch.condominiosAtivos !== undefined) {
    atual = {
      ...atual,
      condominiosAtivos: patch.condominiosAtivos,
      ativo: patch.condominiosAtivos.length > 0,
    };
  }

  if (patch.mensagem !== undefined) {
    if (mensagemAtual.mensagemStatus === "em_aprovacao") {
      throw new IntegracaoWhatsappServiceError(
        "Esta mensagem está em aprovação na Meta e não pode ser editada. Aguarde a resposta da Meta.",
        409,
      );
    }

    const texto = patch.mensagem.trim();
    if (!texto) {
      atual = definirMensagemProcessoDisparo(atual, processoId, {
        mensagem: "",
        templateName: "",
        mensagemStatus: "rascunho",
      });
    } else if (!integracaoWhatsappConfigurada()) {
      atual = definirMensagemProcessoDisparo(atual, processoId, {
        mensagem: texto,
        templateName: "",
        mensagemStatus: "rascunho",
      });
    } else {
      const template = await resolverTemplateMetaPeloTexto(texto);
      if (template && statusTemplateAprovado(template.status)) {
        atual = definirMensagemProcessoDisparo(atual, processoId, {
          mensagem: texto,
          templateName: template.name,
          mensagemStatus: "aprovada",
        });
        if (template.language.trim()) {
          atual = { ...atual, languageCode: template.language.trim() };
        }
      } else {
        const nome = gerarNomeTemplateDisparo(processoId);
        let criado;
        try {
          criado = await solicitarAprovacaoTemplateIntegracaoWhatsapp({
            name: nome,
            body: texto,
            language: atual.languageCode,
          });
        } catch (error) {
          const msg = error instanceof Error ? error.message : "Falha ao enviar template para a Meta.";
          throw new IntegracaoWhatsappServiceError(msg, 502);
        }
        atual = definirMensagemProcessoDisparo(atual, processoId, {
          mensagem: texto,
          templateName: criado.name?.trim() || nome,
          mensagemStatus: "em_aprovacao",
        });
        if (criado.language?.trim()) {
          atual = { ...atual, languageCode: criado.language.trim() };
        }
      }
    }
  }

  return salvarConfigDisparoWhatsapp(parseDisparoWhatsappConfig(atual));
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
  const config = await sincronizarStatusMensagemComMeta(obterConfigDisparoWhatsappMemoria());
  const mensagemProc = obterMensagemProcessoDisparo(config, PROCESSO_DISPARO_USADO_NA_FILA);
  if (!mensagemProc.mensagem.trim() || !mensagemProc.templateName.trim()) {
    throw new IntegracaoWhatsappServiceError("Configure a mensagem do disparo antes de enviar.", 400);
  }
  if (mensagemProc.mensagemStatus === "em_aprovacao") {
    throw new IntegracaoWhatsappServiceError(
      "A mensagem ainda está em aprovação na Meta. Aguarde antes de enviar os disparos.",
      409,
    );
  }
  if (mensagemProc.mensagemStatus !== "aprovada") {
    throw new IntegracaoWhatsappServiceError(
      "Salve uma mensagem vinculada a um template aprovado na Meta antes de enviar.",
      400,
    );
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