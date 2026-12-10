import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import {
  condominioAtivo,
  debitoEmAbertoOperacional,
  hojeIso,
  unidadeNaFilaCobrancaAtiva,
  type Cadastros,
} from "@/data/catalogo";
import { loadFullOperationalCadastros } from "@/lib/db/cadastros-scope";
import { promoverUnidadeParaCobrancaSeDebitoEmAberto } from "@/lib/debitos/promover-unidade-cobranca";
import {
  computeDelinquencyTracking,
  isAboveDelinquencyTrackingLimit,
  resolveDelinquencyTrackingDays,
} from "@/lib/inadimplencia/delinquency-tracking";
import { aplicarCondominiosDisparoWhatsappAtivos } from "@/lib/integracao-whatsapp/condominio-disparo-whatsapp";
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
  carregarConfigDisparoWhatsappDoPostgres,
  obterMensagemProcessoDisparo,
  parseDisparoWhatsappConfig,
  salvarConfigDisparoWhatsapp,
  type DisparoWhatsappConfig,
} from "@/lib/integracao-whatsapp/config";
import {
  corpoMetaParaMensagemDisparo,
  mensagemDisparoParaCorpoMeta,
  prepararCorpoMetaDisparo,
  saudacaoHorarioDisparoWhatsapp,
} from "@/shared/constants/disparo-whatsapp-mensagem";
import { digitosTelefone } from "@/lib/telefone";

export type LoteDisparoStatus = "em_revisao" | "enviando" | "concluido" | "cancelado";
export type ItemDisparoStatus = "pendente_revisao" | "enviado" | "falha" | "excluido";

/** Máximo de mensagens por chamada ao assistente; o restante segue em pacotes automáticos. */
export const TAMANHO_PACOTE_ENVIO_DISPARO_WHATSAPP = 25;
/** Intervalo mínimo entre pacotes do mesmo envio. */
export const INTERVALO_PACOTES_ENVIO_DISPARO_WHATSAPP_MS = 5 * 60 * 1000;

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

function statusTemplateRecusado(status: string) {
  const valor = status.trim().toUpperCase();
  return valor === "REJECTED" || valor === "DISABLED" || valor === "DELETED";
}

function gerarNomeTemplateDisparo(processoId: string) {
  const sufixo = Date.now().toString(36);
  const base = processoId.replace(/[^a-z0-9_]/gi, "_").toLowerCase() || "disparo";
  return `${base}_${sufixo}`.slice(0, 512);
}

function patchSincronizacaoMetaProcesso(
  mensagemProc: ReturnType<typeof obterMensagemProcessoDisparo>,
  templates: Awaited<ReturnType<typeof listarTemplatesIntegracaoWhatsapp>>,
  variaveisOrdem: readonly string[],
): Partial<ReturnType<typeof obterMensagemProcessoDisparo>> | null {
  if (mensagemProc.mensagemStatus !== "em_aprovacao" && mensagemProc.templateName.trim()) {
    const atual = templates.find((item) => item.name === mensagemProc.templateName);
    if (atual && statusTemplateAprovado(atual.status)) {
      return {
        mensagem: corpoMetaParaMensagemDisparo(atual.body, variaveisOrdem),
        templateName: atual.name,
        mensagemStatus: "aprovada",
      };
    }
    if (atual && statusTemplateEmAprovacao(atual.status)) {
      return { mensagemStatus: "em_aprovacao" };
    }
    if (atual && statusTemplateRecusado(atual.status)) {
      return { mensagemStatus: "recusada" };
    }
    return null;
  }
  if (mensagemProc.mensagemStatus !== "em_aprovacao") return null;

  const alvo = normalizarTextoTemplate(mensagemDisparoParaCorpoMeta(mensagemProc.mensagem));
  const porNome = mensagemProc.templateName
    ? templates.find((item) => item.name === mensagemProc.templateName)
    : null;
  const porTexto = templates.find((item) => normalizarTextoTemplate(item.body) === alvo);
  const template = porNome ?? porTexto;
  if (!template) return null;

  if (statusTemplateAprovado(template.status)) {
    return {
      mensagem: corpoMetaParaMensagemDisparo(template.body, variaveisOrdem),
      templateName: template.name,
      mensagemStatus: "aprovada",
    };
  }
  if (statusTemplateEmAprovacao(template.status)) {
    return { templateName: template.name, mensagemStatus: "em_aprovacao" };
  }
  if (statusTemplateRecusado(template.status)) {
    return { mensagemStatus: "recusada" };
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
    const patch = patchSincronizacaoMetaProcesso(mensagemProc, templates, atual.variaveisOrdem);
    if (!patch) continue;
    atual = definirMensagemProcessoDisparo(atual, processoId, patch);
    mudou = true;
  }

  if (mudou) return salvarConfigDisparoWhatsapp(atual);
  return config;
}

export async function obterPainelDisparoWhatsapp() {
  let config = await carregarConfigDisparoWhatsappDoPostgres();
  try {
    config = await sincronizarStatusMensagemComMeta(config);
  } catch (error) {
    console.warn(
      "[whatsapp-disparo] Falha ao sincronizar mensagens com a Meta:",
      error instanceof Error ? error.message : error,
    );
  }
  try {
    await sincronizarCandidatosDisparoWhatsapp();
  } catch (error) {
    console.warn(
      "[whatsapp-disparo] Falha ao sincronizar candidatos:",
      error instanceof Error ? error.message : error,
    );
  }
  const lote = await prisma.whatsappDisparoLote.findFirst({
    where: { status: { in: ["em_revisao", "enviando"] } },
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

/** Coloca na fila operacional unidades com débito acima do prazo (ex.: ainda em Sem cobrança). */
async function promoverUnidadesParaFilaDisparoWhatsapp(
  cadastros: Cadastros,
  condominiosAtivos: number[],
  dataReferencia: string,
): Promise<boolean> {
  const restricao = condominiosAtivos.length > 0 ? new Set(condominiosAtivos) : null;
  const unidadesTratadas = new Set<number>();
  let promoveu = false;

  for (const debito of cadastros.debitos) {
    if (!debitoEmAbertoOperacional(debito)) continue;
    if (restricao && !restricao.has(debito.condominioId)) continue;

    const condominio = cadastros.condominios.find((item) => item.id === debito.condominioId);
    if (!condominio || !condominioAtivo(condominio)) continue;

    const trackingDays = resolveDelinquencyTrackingDays(condominio);
    const tracking = computeDelinquencyTracking(debito.dataVencimento, dataReferencia, trackingDays);
    if (!isAboveDelinquencyTrackingLimit(tracking.elapsedDays, trackingDays)) continue;

    if (unidadesTratadas.has(debito.unidadeId)) continue;
    unidadesTratadas.add(debito.unidadeId);

    const unidade = cadastros.unidades.find((item) => item.id === debito.unidadeId);
    if (!unidade || unidade.status === "Inativa" || unidadeNaFilaCobrancaAtiva(unidade)) continue;

    const salva = await promoverUnidadeParaCobrancaSeDebitoEmAberto(debito.unidadeId, debito);
    if (salva) promoveu = true;
  }

  return promoveu;
}

export async function sincronizarCandidatosDisparoWhatsapp() {
  const config = await carregarConfigDisparoWhatsappDoPostgres();
  if (!config.ativo) {
    return { atualizados: 0, motivo: "desativado" as const };
  }

  const envioEmAndamento = await prisma.whatsappDisparoLote.findFirst({
    where: { status: "enviando" },
    select: { id: true },
  });
  if (envioEmAndamento) {
    return { atualizados: 0, motivo: "envio_em_andamento" as const };
  }

  const dataReferencia = hojeIso();
  let cadastros = await loadFullOperationalCadastros();
  if (await promoverUnidadesParaFilaDisparoWhatsapp(cadastros, config.condominiosAtivos, dataReferencia)) {
    cadastros = await loadFullOperationalCadastros();
  }
  const candidatos = listarCandidatosDisparoWhatsapp(
    cadastros,
    dataReferencia,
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

    const telefoneIncluivel = candidato.telefone.length >= 10;

    const existente = await prisma.whatsappDisparoItem.findUnique({
      where: { idempotencyKey: candidato.idempotencyKey },
    });

    if (existente) {
      if (existente.status === "enviado") continue;
      const reentrada = existente.status === "excluido" || existente.status === "falha";
      const incluido = telefoneIncluivel && (reentrada ? true : existente.included);
      await prisma.whatsappDisparoItem.update({
        where: { id: existente.id },
        data: {
          loteId: lote.id,
          unitId: candidato.unidadeId,
          debtId: candidato.debitoId,
          phone: candidato.telefone,
          included: incluido,
          status: "pendente_revisao",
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
        included: telefoneIncluivel,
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
  let atual = await carregarConfigDisparoWhatsappDoPostgres();
  const processoId =
    patch.processoEdicaoMensagem?.trim() ||
    (typeof patch.processoMensagemAtivo === "string" ? patch.processoMensagemAtivo.trim() : "") ||
    PROCESSO_DISPARO_USADO_NA_FILA;
  const mensagemAtual = obterMensagemProcessoDisparo(atual, processoId);
  let condominiosAlterados = false;

  if (patch.condominiosAtivos !== undefined) {
    const ids = await aplicarCondominiosDisparoWhatsappAtivos(patch.condominiosAtivos);
    atual = { ...atual, condominiosAtivos: ids };
    condominiosAlterados = true;
  }

  if (patch.mensagem !== undefined) {
    if (mensagemAtual.mensagemStatus === "em_aprovacao") {
      throw new IntegracaoWhatsappServiceError(
        "Esta mensagem está em aprovação na Meta e não pode ser editada. Aguarde a resposta da Meta.",
        409,
      );
    }

    const textoEditor = patch.mensagem.trim();
    const { corpo: corpoMeta, ordemUsada } = prepararCorpoMetaDisparo(textoEditor);
    if (!textoEditor) {
      atual = definirMensagemProcessoDisparo(atual, processoId, {
        mensagem: "",
        templateName: "",
        mensagemStatus: "rascunho",
      });
    } else if (!integracaoWhatsappConfigurada()) {
      atual = definirMensagemProcessoDisparo(atual, processoId, {
        mensagem: textoEditor,
        templateName: "",
        mensagemStatus: "rascunho",
      });
    } else {
      if (ordemUsada.length > 0) {
        atual = { ...atual, variaveisOrdem: ordemUsada };
      }
      const template = await resolverTemplateMetaPeloTexto(corpoMeta);
      if (template && statusTemplateAprovado(template.status)) {
        atual = definirMensagemProcessoDisparo(atual, processoId, {
          mensagem: textoEditor,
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
            body: corpoMeta,
            language: atual.languageCode,
          });
        } catch (error) {
          const msg = error instanceof Error ? error.message : "Falha ao enviar template para a Meta.";
          throw new IntegracaoWhatsappServiceError(msg, 502);
        }
        atual = definirMensagemProcessoDisparo(atual, processoId, {
          mensagem: textoEditor,
          templateName: criado.name?.trim() || nome,
          mensagemStatus: "em_aprovacao",
        });
        if (criado.language?.trim()) {
          atual = { ...atual, languageCode: criado.language.trim() };
        }
      }
    }
  }

  const salva = await salvarConfigDisparoWhatsapp(parseDisparoWhatsappConfig(atual));
  if (condominiosAlterados && salva.ativo) {
    await sincronizarCandidatosDisparoWhatsapp();
  }
  return salva;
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
    if (patch.incluido === true) {
      const atual = await prisma.whatsappDisparoItem.findFirst({
        where: { id: patch.id, loteId: lote.id, status: "pendente_revisao" },
        select: { phone: true },
      });
      const digitos =
        telefone !== undefined ? telefone : digitosTelefone(atual?.phone ?? "");
      if (digitos.length < 10) {
        throw new IntegracaoWhatsappServiceError(
          "Informe um WhatsApp válido antes de incluir este condômino.",
          400,
        );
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

async function primeiroNomeColaboradorDisparo(userId: number) {
  const row = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  const completo = row?.name?.trim() ?? "";
  const primeiro = completo.split(/\s+/)[0] ?? "";
  return primeiro || "Equipe";
}

async function validarConfigParaEnvioDisparoWhatsapp() {
  const config = await sincronizarStatusMensagemComMeta(await carregarConfigDisparoWhatsappDoPostgres());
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
  return config;
}

async function enviarPacoteDisparoWhatsapp(loteId: number, userId: number) {
  const config = await validarConfigParaEnvioDisparoWhatsapp();
  const itens = await prisma.whatsappDisparoItem.findMany({
    where: { loteId, included: true, status: "pendente_revisao" },
    orderBy: { id: "asc" },
    take: TAMANHO_PACOTE_ENVIO_DISPARO_WHATSAPP,
  });

  if (itens.length === 0) {
    await prisma.whatsappDisparoLote.update({
      where: { id: loteId },
      data: { status: "concluido" },
    });
    return { enviados: 0, falhas: 0, restantes: 0, emAndamento: false };
  }

  const nomeColaborador = await primeiroNomeColaboradorDisparo(userId);
  const payload = itens.map((item) => {
    const vars =
      item.templateVariables && typeof item.templateVariables === "object"
        ? (item.templateVariables as Record<string, string>)
        : {};
    const varsEnvio = {
      ...vars,
      saudacao: saudacaoHorarioDisparoWhatsapp(),
      nome_atendente: nomeColaborador,
    };
    return {
      externalId: String(item.id),
      phone: item.phone,
      templateName: config.templateName,
      languageCode: config.languageCode,
      components: montarComponentsMeta(config.variaveisOrdem, varsEnvio),
    };
  });

  const resposta = await enviarMensagensIntegracaoWhatsapp(payload);
  const results = resposta.results ?? [];
  const porId = new Map(results.map((row) => [row.externalId, row]));
  const agora = new Date();

  for (const item of itens) {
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

  const restantes = await prisma.whatsappDisparoItem.count({
    where: { loteId, included: true, status: "pendente_revisao" },
  });
  const emAndamento = restantes > 0;
  if (!emAndamento) {
    await prisma.whatsappDisparoLote.update({
      where: { id: loteId },
      data: { status: "concluido" },
    });
  }

  const enviados = results.filter((row) => row.ok).length;
  const falhas = results.length - enviados;
  return { enviados, falhas, restantes, emAndamento };
}

export async function executarPacotesDisparoWhatsappPendentes() {
  const lotes = await prisma.whatsappDisparoLote.findMany({
    where: { status: "enviando" },
    orderBy: { approvedAt: "asc" },
  });

  for (const lote of lotes) {
    if (!lote.approvedByUserId) continue;

    const ultimoEnvio = await prisma.whatsappDisparoItem.aggregate({
      where: { loteId: lote.id, sentAt: { not: null } },
      _max: { sentAt: true },
    });
    const ultimo = ultimoEnvio._max.sentAt;
    if (ultimo && Date.now() - ultimo.getTime() < INTERVALO_PACOTES_ENVIO_DISPARO_WHATSAPP_MS) {
      continue;
    }

    try {
      await enviarPacoteDisparoWhatsapp(lote.id, lote.approvedByUserId);
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : String(error);
      console.error(`[whatsapp-disparo] pacote do lote ${lote.id} falhou:`, mensagem);
    }
  }
}

export async function aprovarEnvioDisparoWhatsapp(userId: number) {
  await validarConfigParaEnvioDisparoWhatsapp();

  const envioEmAndamento = await prisma.whatsappDisparoLote.findFirst({
    where: { status: "enviando" },
    select: { id: true },
  });
  if (envioEmAndamento) {
    throw new IntegracaoWhatsappServiceError(
      "Já há um envio em andamento. Aguarde até concluir os destinos pendentes.",
      409,
    );
  }

  const lote = await prisma.whatsappDisparoLote.findFirst({
    where: { status: "em_revisao" },
    orderBy: { generatedAt: "desc" },
    include: {
      items: {
        where: { included: true, status: "pendente_revisao" },
        select: { id: true },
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

  try {
    const resultado = await enviarPacoteDisparoWhatsapp(lote.id, userId);
    return { loteId: lote.id, ...resultado };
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
}