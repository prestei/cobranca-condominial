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
import { resolverPermissoesUsuario } from "@/lib/permissions/access";
import { usuarioRestritoCarteiraDisparoWhatsapp } from "@/lib/integracao-whatsapp/escopo-disparo";
import { promoverUnidadeParaCobrancaSeDebitoEmAberto } from "@/lib/debitos/promover-unidade-cobranca";
import {
  computeDelinquencyTracking,
  isAboveDelinquencyTrackingLimit,
  resolveDelinquencyTrackingDays,
} from "@/lib/inadimplencia/delinquency-tracking";
import { aplicarCondominiosDisparoWhatsappAtivos } from "@/lib/integracao-whatsapp/condominio-disparo-whatsapp";
import {
  chaveIdempotenciaDisparoWhatsapp,
  listarCandidatosDisparoWhatsapp,
  resolverIncluidoDisparoSincronizado,
  resolverTelefoneDisparoSincronizado,
  type CandidatoDisparoWhatsapp,
} from "@/lib/integracao-whatsapp/elegibilidade";
import { montarComponentsMeta, montarVariaveisDisparo } from "@/lib/integracao-whatsapp/montar-variaveis";
import { chaveConexaoDisparoParaCondominio } from "@/shared/lib/disparo-whatsapp-mensagem-resolucao";
import {
  identificacaoUnidadeDisparoWhatsapp,
  rotuloUnidadeVariavelDisparoWhatsapp,
} from "@/shared/lib/disparo-whatsapp-rotulo-unidade";
import { contatoResponsavelDaUnidade, numeroWhatsAppPreferido } from "@/shared/lib/contato-responsavel";
import {
  enviarMensagensIntegracaoWhatsapp,
  integracaoWhatsappConfigurada,
  listarTemplatesIntegracaoWhatsapp,
  solicitarAprovacaoTemplateIntegracaoWhatsapp,
} from "@/lib/integracao-whatsapp/client";
import {
  normalizarErroChamadaAssistenteWhatsapp,
  timeoutEnvioMensagensAssistenteMs,
} from "@/lib/integracao-whatsapp-externa/cliente-assistente";
import {
  PROCESSO_DISPARO_COBRANCA_PRAZO,
  PROCESSO_DISPARO_USADO_NA_FILA,
  CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP,
  chaveConexaoConfigDisparoWhatsapp,
  connectionIdApiDisparoWhatsapp,
  definirMensagemDisparoParaConexao,
  carregarConfigDisparoWhatsappDoPostgres,
  normalizarDisparoWhatsappConfig,
  obterLanguageCodeDisparoParaConexao,
  obterMensagemDisparoParaConexao,
  obterMensagemProcessoDisparo,
  obterVariaveisOrdemDisparoParaConexao,
  parseDisparoWhatsappConfig,
  salvarConfigDisparoWhatsapp,
  type DisparoWhatsappConfig,
} from "@/lib/integracao-whatsapp/config";
import {
  corpoMetaParaMensagemDisparo,
  mensagemDisparoParaCorpoMeta,
  nomeTemplateDisparoCobrancaPrazo,
  ordemVariaveisParaCorpoMetaAprovado,
  prepararCorpoMetaDisparo,
  saudacaoHorarioDisparoWhatsapp,
  primeiroNomeColaboradorExibidoDisparoWhatsapp,
  mensagemStatusDisparoDeStatusMeta,
  statusTemplateMetaWhatsappAprovado,
  statusTemplateMetaWhatsappVinculavelDisparo,
  templateMetaAprovadoParaEnvioDisparo,
} from "@/shared/constants/disparo-whatsapp-mensagem";
import { digitosTelefone } from "@/lib/telefone";
import {
  AtendimentoServiceError,
  criarAtendimentoRegistroDisparoWhatsapp,
} from "@/lib/atendimentos/service";
import { deleteServiceTicket } from "@/lib/db/repositories/service-ticket-repository";
import {
  getCadastrosEscopo,
  invalidateServiceContextCache,
  openAssignmentForUnit,
} from "@/lib/db/service-context";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import { permissoesDoUsuarioId } from "@/lib/permissions/access";
import { temPermissao } from "@/lib/permissions/check";
import { registrarErroSistema, registrarLogSistema } from "@/server/lib/log-sistema";

export type LoteDisparoStatus = "em_revisao" | "enviando" | "concluido" | "cancelado";
export type ItemDisparoStatus = "pendente_revisao" | "enviado" | "falha" | "excluido";

/** Máximo de mensagens por chamada ao assistente; o restante segue em pacotes ao atualizar o painel. */
export const TAMANHO_PACOTE_ENVIO_DISPARO_WHATSAPP = 25;
/** Intervalo mínimo entre pacotes do mesmo envio. */
export const INTERVALO_PACOTES_ENVIO_DISPARO_WHATSAPP_MS = 5 * 60 * 1000;

const ORIGEM_LOG_FLUXO_ENVIO_DISPARO_WHATSAPP = "whatsapp-disparo/envio";
/** Sem nenhum item processado após esse tempo, o lote em "enviando" volta para revisão. */
/** Sem progresso no item — folga acima do timeout HTTP de um pacote de 25 no assistente. */
const TEMPO_LOTE_ENVIANDO_TRAVADO_MS = 7 * 60 * 1000;

const pacotesDisparoWhatsappEmExecucao = new Set<number>();

function logFluxoEnvioDisparoWhatsapp(
  nivel: "info" | "aviso" | "erro",
  mensagem: string,
  detalhe?: string,
) {
  void registrarLogSistema({
    nivel,
    origem: ORIGEM_LOG_FLUXO_ENVIO_DISPARO_WHATSAPP,
    mensagem,
    detalhe,
  });
}

type ContextoAuditoriaDisparo = {
  usuarioId: number;
  meta?: { ip?: string; userAgent?: string };
};

function snapshotConfigDisparoAuditoria(
  config: DisparoWhatsappConfig,
  processoId: string,
  conexaoChave: string,
): string {
  const connectionIdApi = connectionIdApiDisparoWhatsapp(conexaoChave);
  const msg = obterMensagemDisparoParaConexao(config, connectionIdApi, processoId);
  return JSON.stringify({
    ativo: config.ativo,
    condominiosAtivos: config.condominiosAtivos.length,
    processo: processoId,
    templateName: msg.templateName,
    mensagemStatus: msg.mensagemStatus,
  });
}

async function auditarDisparoWhatsapp(
  contexto: ContextoAuditoriaDisparo | undefined,
  entry: {
    entity: string;
    recordId: string;
    action: string;
    previousData?: string;
    newData?: string;
    changedFields?: string;
  },
): Promise<void> {
  if (!contexto?.usuarioId) return;
  await writeAuditLog({
    ...entry,
    userId: contexto.usuarioId,
    ip: contexto.meta?.ip,
    userAgent: contexto.meta?.userAgent,
  });
}

export class IntegracaoWhatsappServiceError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "IntegracaoWhatsappServiceError";
  }
}

function normalizarEmailDisparo(valor: string) {
  return valor.trim().toLocaleLowerCase("pt-BR");
}

function emailDisparoValido(email: string) {
  if (!email) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

type VinculoDisparoItem = {
  responsavelId: number;
  tipo: string;
  nome: string;
  principal: boolean;
  telefone: string;
  whatsapp: string;
  email: string;
};

type ContatoResponsavelDisparo = {
  responsavelId: number;
  nome: string;
  email: string;
  telefone: string;
  whatsapp: string;
};

type DadosResponsaveisUnidadeDisparo = {
  contato: ContatoResponsavelDisparo | null;
  vinculos: VinculoDisparoItem[];
};

function mapItem(
  row: {
    id: number;
    lote_id: number;
    unidade_id: number;
    debito_id: number;
    telefone: string;
    incluido: boolean;
    situacao: string;
    chave_idempotencia: string;
    erro: string | null;
    enviado_em: Date | null;
    nome_titular: string | null;
    nome_condominio: string | null;
    rotulo_unidade: string | null;
    dias_atraso: number | null;
    referencia_debito: string | null;
    variaveis_template: unknown;
  },
  extras?: {
    email?: string;
    telefone?: string;
    responsavelId?: number | null;
    nomeTitular?: string;
    vinculos?: VinculoDisparoItem[];
    condominioId?: number;
  },
) {
  const telefoneItem = digitosTelefone(row.telefone);
  const telefoneContato = digitosTelefone(extras?.telefone ?? "");
  const telefone = telefoneItem.length >= 10 ? telefoneItem : telefoneContato;
  return {
    id: row.id,
    lote_id: row.lote_id,
    unidadeId: row.unidade_id,
    condominioId: extras?.condominioId ?? 0,
    debitoId: row.debito_id,
    telefone,
    email: extras?.email ?? "",
    responsavelId: extras?.responsavelId ?? null,
    vinculos: extras?.vinculos ?? [],
    incluido: row.incluido,
    status: row.situacao,
    chaveIdempotencia: row.chave_idempotencia,
    erro: row.erro,
    enviadoEm: row.enviado_em?.toISOString() ?? null,
    nomeTitular: extras?.nomeTitular ?? row.nome_titular ?? "",
    nomeCondominio: row.nome_condominio ?? "",
    rotuloUnidade: row.rotulo_unidade ?? "",
    diasAtraso: row.dias_atraso ?? 0,
    referenciaDebito: row.referencia_debito ?? "",
    variaveisTemplate: row.variaveis_template ?? {},
  };
}

function pontuarContatoResponsavelDisparo(item: {
  principal: boolean | null;
  email: string;
  telefone: string;
  whatsapp: string;
}) {
  let score = 0;
  if (digitosTelefone(item.whatsapp || item.telefone).length >= 10) score += 100;
  if (item.email.includes("@")) score += 40;
  if (item.principal) score += 10;
  return score;
}

const ORDEM_TIPO_VINCULO_DISPARO = ["Proprietario", "Inquilino", "Administrador", "Sindico"] as const;

function ordenarVinculosDisparo(a: VinculoDisparoItem, b: VinculoDisparoItem) {
  const ia = ORDEM_TIPO_VINCULO_DISPARO.indexOf(a.tipo as (typeof ORDEM_TIPO_VINCULO_DISPARO)[number]);
  const ib = ORDEM_TIPO_VINCULO_DISPARO.indexOf(b.tipo as (typeof ORDEM_TIPO_VINCULO_DISPARO)[number]);
  const ordemA = ia === -1 ? ORDEM_TIPO_VINCULO_DISPARO.length : ia;
  const ordemB = ib === -1 ? ORDEM_TIPO_VINCULO_DISPARO.length : ib;
  if (ordemA !== ordemB) return ordemA - ordemB;
  if (a.principal !== b.principal) return a.principal ? -1 : 1;
  return a.nome.localeCompare(b.nome, "pt-BR");
}

function chaveDeduplicacaoVinculoDisparo(vinculo: Pick<VinculoDisparoItem, "tipo" | "nome">) {
  return `${vinculo.tipo}|${vinculo.nome.trim().toLocaleLowerCase("pt-BR")}`;
}

/** Remove cadastros duplicados (mesmo nome/tipo), preferindo quem tem contato. */
function deduplicarVinculosDisparo(vinculos: VinculoDisparoItem[]) {
  const porChave = new Map<string, VinculoDisparoItem>();
  for (const vinculo of vinculos) {
    const chave = chaveDeduplicacaoVinculoDisparo(vinculo);
    const atual = porChave.get(chave);
    if (!atual) {
      porChave.set(chave, vinculo);
      continue;
    }
    const scoreAtual = pontuarContatoResponsavelDisparo(atual);
    const scoreNovo = pontuarContatoResponsavelDisparo(vinculo);
    if (scoreNovo > scoreAtual || (scoreNovo === scoreAtual && vinculo.principal && !atual.principal)) {
      porChave.set(chave, vinculo);
    }
  }
  return [...porChave.values()].sort(ordenarVinculosDisparo);
}

/** Todos os vínculos da unidade, sem duplicata; ordem com proprietário primeiro. */
function candidatosContatoDisparo(vinculos: VinculoDisparoItem[]) {
  return deduplicarVinculosDisparo(vinculos);
}

function escolherVinculoDisparo(vinculos: VinculoDisparoItem[], nomeTitular: string | null | undefined) {
  const candidatos = candidatosContatoDisparo(vinculos);
  if (candidatos.length === 0) return null;
  const titularSalvo = (nomeTitular ?? "").trim().toLocaleLowerCase("pt-BR");
  if (titularSalvo) {
    const porNome = candidatos.find(
      (vinculo) => vinculo.nome.trim().toLocaleLowerCase("pt-BR") === titularSalvo,
    );
    if (porNome) return porNome;
  }
  return (
    candidatos.find((vinculo) => vinculo.tipo === "Proprietario") ?? candidatos[0] ?? null
  );
}

/** Contato e vínculos da unidade — prioriza quem tem WhatsApp/telefone ou e-mail. */
async function dadosResponsaveisPorUnidades(unidadeIds: number[]) {
  const ids = [...new Set(unidadeIds)].filter((id) => id > 0);
  const mapa = new Map<number, DadosResponsaveisUnidadeDisparo>();
  if (ids.length === 0) return mapa;

  const vinculos = await prisma.unidade_responsavel.findMany({
    where: { unidade_id: { in: ids } },
    select: {
      unidade_id: true,
      principal: true,
      tipo_vinculo: true,
      responsavel_id: true,
      responsavel: {
        select: { id: true, nome: true, email: true, telefone: true, telefone_whatsapp: true },
      },
    },
  });

  const porUnidade = new Map<number, typeof vinculos>();
  for (const vinculo of vinculos) {
    const lista = porUnidade.get(vinculo.unidade_id) ?? [];
    lista.push(vinculo);
    porUnidade.set(vinculo.unidade_id, lista);
  }

  for (const [unidadeId, lista] of porUnidade) {
    let melhor: ContatoResponsavelDisparo | null = null;
    let melhorScore = -1;
    const vinculosUnidade: VinculoDisparoItem[] = [];

    for (const vinculo of lista) {
      const email = vinculo.responsavel.email?.trim() ?? "";
      const telefone = vinculo.responsavel.telefone?.trim() ?? "";
      const whatsapp = vinculo.responsavel.telefone_whatsapp?.trim() ?? "";
      const nome = vinculo.responsavel.nome?.trim() || "—";
      const score = pontuarContatoResponsavelDisparo({
        principal: vinculo.principal,
        email,
        telefone,
        whatsapp,
      });
      if (score > melhorScore) {
        melhorScore = score;
        melhor = {
          responsavelId: vinculo.responsavel.id,
          nome,
          email,
          telefone,
          whatsapp,
        };
      }

      vinculosUnidade.push({
        responsavelId: vinculo.responsavel.id,
        tipo: vinculo.tipo_vinculo?.trim() || "—",
        nome,
        principal: Boolean(vinculo.principal),
        telefone,
        whatsapp,
        email,
      });
    }

    mapa.set(unidadeId, {
      contato: melhor,
      vinculos: deduplicarVinculosDisparo(vinculosUnidade),
    });
  }
  return mapa;
}

async function contatoResponsavelPorUnidades(unidadeIds: number[]) {
  const dados = await dadosResponsaveisPorUnidades(unidadeIds);
  const mapa = new Map<number, ContatoResponsavelDisparo>();
  for (const [unidadeId, item] of dados) {
    if (item.contato) mapa.set(unidadeId, item.contato);
  }
  return mapa;
}

function statusTemplateAprovado(status: string) {
  return statusTemplateMetaWhatsappAprovado(status);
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

function buscarTemplateAprovadoCobrancaPrazoPorCorpo(
  templates: Awaited<ReturnType<typeof listarTemplatesIntegracaoWhatsapp>>,
  corpoMeta: string,
) {
  const alvo = normalizarTextoTemplate(corpoMeta);
  if (!alvo) return null;
  return (
    templates.find(
      (item) =>
        nomeTemplateDisparoCobrancaPrazo(item.name) &&
        statusTemplateAprovado(item.status) &&
        normalizarTextoTemplate(item.body) === alvo,
    ) ?? null
  );
}

function patchSincronizacaoMetaProcesso(
  processoId: string,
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

  const corpoMeta = mensagemDisparoParaCorpoMeta(mensagemProc.mensagem, variaveisOrdem);
  const alvo = normalizarTextoTemplate(corpoMeta);

  if (processoId === PROCESSO_DISPARO_COBRANCA_PRAZO) {
    const reaproveitado = buscarTemplateAprovadoCobrancaPrazoPorCorpo(templates, corpoMeta);
    if (reaproveitado) {
      return {
        mensagem: corpoMetaParaMensagemDisparo(reaproveitado.body, variaveisOrdem),
        templateName: reaproveitado.name,
        mensagemStatus: "aprovada",
      };
    }
  }

  const porNome = mensagemProc.templateName
    ? templates.find((item) => item.name === mensagemProc.templateName)
    : null;
  const porTexto =
    processoId === PROCESSO_DISPARO_COBRANCA_PRAZO
      ? null
      : templates.find((item) => normalizarTextoTemplate(item.body) === alvo);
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

async function sincronizarStatusMensagemComMeta(
  config: DisparoWhatsappConfig,
  opcoes?: { sync?: boolean },
): Promise<DisparoWhatsappConfig> {
  if (!integracaoWhatsappConfigurada()) return config;

  const aguardandoMeta = Object.entries(config.mensagensPorConexao ?? {}).some(([, processos]) =>
    Object.values(processos).some((row) => row.mensagemStatus === "em_aprovacao"),
  );
  if (!aguardandoMeta) return config;

  let atual = config;
  let mudou = false;

  for (const [chaveConexao, processos] of Object.entries(atual.mensagensPorConexao ?? {})) {
    const connectionId = connectionIdApiDisparoWhatsapp(chaveConexao);
    let templates: Awaited<ReturnType<typeof listarTemplatesIntegracaoWhatsapp>>;
    try {
      templates = await listarTemplatesIntegracaoWhatsapp({
        connectionId,
        sync: opcoes?.sync === true,
      });
    } catch (error) {
      console.warn(
        "[whatsapp-disparo] Sincronização de templates ignorada:",
        error instanceof Error ? error.message : error,
      );
      continue;
    }

    for (const processoId of Object.keys(processos)) {
      const mensagemProc = obterMensagemDisparoParaConexao(atual, connectionId, processoId);
      if (mensagemProc.mensagemStatus !== "em_aprovacao") continue;
      const variaveisOrdem = obterVariaveisOrdemDisparoParaConexao(atual, connectionId);
      const patch = patchSincronizacaoMetaProcesso(
        processoId,
        mensagemProc,
        templates,
        variaveisOrdem,
      );
      if (!patch) continue;
      atual = definirMensagemDisparoParaConexao(atual, chaveConexao, processoId, patch);
      mudou = true;
    }
  }

  if (mudou) return salvarConfigDisparoWhatsapp(atual);
  return config;
}

const LIMITE_HISTORICO_ENVIO_DISPARO_WHATSAPP = 500;

/** Mesmo rótulo da palitagem manual (ex.: tentativa WhatsApp no histórico da unidade). */
const ASSUNTO_PALITAGEM_DISPARO_WHATSAPP = "Disparo de cobrança";

type SnapshotRegistroHistoricoDisparo = {
  id: number;
  lote_id: number;
  unidade_id: number;
  debito_id: number;
  telefone: string;
  chave_idempotencia: string;
  nome_titular: string | null;
  nome_condominio: string | null;
  rotulo_unidade: string | null;
  dias_atraso: number | null;
  referencia_debito: string | null;
};

export type SituacaoHistoricoEnvioDisparoWhatsapp =
  | "enfileirado"
  | "aguardando_pacote"
  | "enviado"
  | "falha";

async function registrarHistoricoEnvioDisparoWhatsapp(
  item: SnapshotRegistroHistoricoDisparo,
  situacao: SituacaoHistoricoEnvioDisparoWhatsapp,
  erro: string | null,
  registradoEm?: Date,
) {
  try {
    await prisma.whatsapp_disparo_envio_registro.create({
      data: {
        chave_idempotencia: item.chave_idempotencia,
        item_id: item.id,
        lote_id: item.lote_id,
        unidade_id: item.unidade_id,
        debito_id: item.debito_id,
        telefone: item.telefone,
        situacao,
        erro,
        registrado_em: registradoEm ?? new Date(),
        nome_titular: item.nome_titular,
        nome_condominio: item.nome_condominio,
        rotulo_unidade: item.rotulo_unidade,
        dias_atraso: item.dias_atraso,
        referencia_debito: item.referencia_debito,
      },
    });
  } catch (error) {
    console.warn(
      "[whatsapp-disparo] Não foi possível gravar histórico de envio:",
      error instanceof Error ? error.message : error,
    );
  }
}

export function payloadIndicaEnvioManualDisparoWhatsapp(payload: Prisma.JsonValue | null | undefined): boolean {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  return (payload as Record<string, unknown>).canal === "manual";
}

function usuarioIdRegistroDisparoWhatsapp(payload: Prisma.JsonValue | null | undefined): number | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const raw = (payload as Record<string, unknown>).usuarioId;
  if (typeof raw === "number" && Number.isInteger(raw) && raw > 0) return raw;
  if (typeof raw === "string" && /^\d+$/.test(raw.trim())) return Number(raw.trim());
  return null;
}

/** Normaliza o retorno do assistente (camelCase ou snake_case) para cruzar com o item da fila. */
export function normalizarResultadoEnvioAssistenteDisparoWhatsapp(row: unknown): {
  externalId: string;
  ok: boolean;
  error?: string;
} | null {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const registro = row as Record<string, unknown>;
  const externalId = String(registro.externalId ?? registro.external_id ?? "").trim();
  if (!externalId) return null;
  const ok = registro.ok === true || registro.success === true;
  const erroBruto = registro.error ?? registro.message;
  const error = typeof erroBruto === "string" && erroBruto.trim() ? erroBruto.trim() : undefined;
  return { externalId, ok, error };
}

function trechoDescricaoPalitagemDisparo(payload: Prisma.JsonValue | null): string {
  const manual = payloadIndicaEnvioManualDisparoWhatsapp(payload);
  return manual
    ? "WhatsApp manual a partir do disparo de cobrança"
    : "WhatsApp automático (disparo de cobrança via template Meta)";
}

async function atendimentoDisparoJaRegistradoParaMomento(
  unidadeId: number,
  momento: Date | null,
  payload: Prisma.JsonValue | null,
): Promise<boolean> {
  const base = momento ?? new Date();
  const inicio = new Date(base.getTime() - 15 * 60 * 1000);
  const fim = new Date(base.getTime() + 15 * 60 * 1000);
  const trechoDescricao = trechoDescricaoPalitagemDisparo(payload);
  const existente = await prisma.atendimento.findFirst({
    where: {
      unidade_id: unidadeId,
      canal: "WhatsApp",
      descricao: { contains: trechoDescricao },
      data_hora: { gte: inicio, lte: fim },
    },
    select: { id: true },
  });
  return existente != null;
}

async function atendimentoDisparoJaRegistradoParaItem(item: {
  unidade_id: number;
  enviado_em: Date | null;
  payload_resposta: Prisma.JsonValue | null;
}): Promise<boolean> {
  return atendimentoDisparoJaRegistradoParaMomento(
    item.unidade_id,
    item.enviado_em,
    item.payload_resposta,
  );
}

type ItemDisparoParaPalitagem = {
  unidade_id: number;
  nome_condominio: string | null;
  rotulo_unidade: string | null;
  referencia_debito: string | null;
  enviado_em: Date | null;
  payload_resposta: Prisma.JsonValue | null;
  lote: { aprovado_por_usuario_id: number | null };
};

async function registrarPalitagemParaItemDisparo(
  item: ItemDisparoParaPalitagem,
  momento: Date | null,
): Promise<boolean> {
  if (await atendimentoDisparoJaRegistradoParaItem(item)) return false;
  const origem = payloadIndicaEnvioManualDisparoWhatsapp(item.payload_resposta) ? "manual" : "automatico";
  let usuarioId =
    usuarioIdRegistroDisparoWhatsapp(item.payload_resposta) ?? item.lote.aprovado_por_usuario_id;
  if (usuarioId == null) {
    const vigente = await openAssignmentForUnit(item.unidade_id);
    usuarioId = vigente?.atendenteId ?? null;
  }
  if (usuarioId == null) return false;
  await registrarPalitagemEnvioDisparoWhatsapp(
    usuarioId,
    item,
    origem,
    undefined,
    momento ?? item.enviado_em,
  );
  return true;
}

async function reconciliarPalitagemDeItensEnviados(unidadeId: number): Promise<boolean> {
  const itens = await prisma.whatsapp_disparo_item.findMany({
    where: { unidade_id: unidadeId, situacao: "enviado" },
    include: { lote: { select: { aprovado_por_usuario_id: true } } },
    orderBy: [{ enviado_em: "desc" }, { id: "desc" }],
    take: 30,
  });
  let registrou = false;
  for (const item of itens) {
    if (await registrarPalitagemParaItemDisparo(item, item.enviado_em)) registrou = true;
  }
  return registrou;
}

async function reconciliarPalitagemDeHistoricoEnvio(unidadeId: number): Promise<boolean> {
  const registros = await prisma.whatsapp_disparo_envio_registro.findMany({
    where: { unidade_id: unidadeId, situacao: "enviado" },
    orderBy: { registrado_em: "desc" },
    take: 30,
  });
  let registrou = false;
  for (const registro of registros) {
    const momento = registro.registrado_em;
    if (await atendimentoDisparoJaRegistradoParaMomento(unidadeId, momento, null)) continue;

    let itemRow = registro.item_id
      ? await prisma.whatsapp_disparo_item.findUnique({
          where: { id: registro.item_id },
          include: { lote: { select: { aprovado_por_usuario_id: true } } },
        })
      : null;
    if (!itemRow && registro.chave_idempotencia?.trim()) {
      itemRow = await prisma.whatsapp_disparo_item.findUnique({
        where: { chave_idempotencia: registro.chave_idempotencia.trim() },
        include: { lote: { select: { aprovado_por_usuario_id: true } } },
      });
    }

    const payload = itemRow?.payload_resposta ?? null;
    const sintetico: ItemDisparoParaPalitagem = itemRow ?? {
      unidade_id: registro.unidade_id,
      nome_condominio: registro.nome_condominio,
      rotulo_unidade: registro.rotulo_unidade,
      referencia_debito: registro.referencia_debito,
      enviado_em: momento,
      payload_resposta: payload,
      lote: { aprovado_por_usuario_id: null },
    };

    if (await registrarPalitagemParaItemDisparo(sintetico, momento)) registrou = true;
  }
  return registrou;
}

/** Garante palitagem para itens já marcados como enviados sem tentativa na unidade (ex.: falha silenciosa). */
export async function reconciliarPalitagemDisparoUnidade(unidadeId: number): Promise<boolean> {
  if (!Number.isInteger(unidadeId) || unidadeId <= 0) return false;
  const deItens = await reconciliarPalitagemDeItensEnviados(unidadeId);
  const deHistorico = await reconciliarPalitagemDeHistoricoEnvio(unidadeId);
  return deItens || deHistorico;
}

function candidatoDisparoFallbackUnidade(
  cadastros: Cadastros,
  unidadeId: number,
): CandidatoDisparoWhatsapp | null {
  const unidade = cadastros.unidades.find((item) => item.id === unidadeId);
  if (!unidade || unidade.status === "Inativa") return null;
  const condominio = cadastros.condominios.find((item) => item.id === unidade.condominioId);
  if (!condominio || !condominioAtivo(condominio)) return null;

  const debitos = cadastros.debitos.filter(
    (debito) => debito.unidadeId === unidadeId && debitoEmAbertoOperacional(debito),
  );
  if (debitos.length === 0) return null;

  const trackingDays = resolveDelinquencyTrackingDays(condominio);
  let escolhido = debitos[0]!;
  let maiorAtraso = -1;
  for (const debito of debitos) {
    const tracking = computeDelinquencyTracking(debito.dataVencimento, hojeIso(), trackingDays);
    if (tracking.elapsedDays > maiorAtraso) {
      maiorAtraso = tracking.elapsedDays;
      escolhido = debito;
    }
  }

  const contato = contatoResponsavelDaUnidade(cadastros, unidadeId);
  const telefone = digitosTelefone(numeroWhatsAppPreferido(contato));
  const tracking = computeDelinquencyTracking(escolhido.dataVencimento, hojeIso(), trackingDays);

  return {
    unidadeId: unidade.id,
    debitoId: escolhido.id,
    condominioId: condominio.id,
    telefone: telefone.length >= 10 ? telefone : "",
    idempotencyKey: chaveIdempotenciaDisparoWhatsapp(unidade.id, escolhido.id, trackingDays),
    titularName: contato.nome.trim(),
    condominiumName: condominio.nome.trim(),
    unitLabel: rotuloUnidadeVariavelDisparoWhatsapp(cadastros, unidade.id),
    elapsedDays: tracking.elapsedDays,
    debtReference: escolhido.referencia?.trim() ?? "",
    trackingDays,
    templateVariables: montarVariaveisDisparo({
      nomeTitular: contato.nome,
      nomeCondominio: condominio.nome,
      rotuloUnidade: rotuloUnidadeVariavelDisparoWhatsapp(cadastros, unidade.id),
      diasAtraso: tracking.elapsedDays,
      referenciaDebito: escolhido.referencia?.trim() ?? "",
      descricaoDebito: escolhido.descricao?.trim() ?? "",
      dataVencimento: escolhido.dataVencimento,
    }),
  };
}

/**
 * Grava envio + histórico + palitagem quando o WhatsApp saiu mas o banco não refletiu (ex.: assistente sem ack).
 */
export async function registrarEnvioDisparoRetroativoUnidade(
  unidadeId: number,
  opcoes?: { usuarioId?: number; enviadoEm?: Date },
): Promise<{ ok: boolean; motivo?: string }> {
  if (!Number.isInteger(unidadeId) || unidadeId <= 0) {
    return { ok: false, motivo: "unidade_invalida" };
  }

  if (await reconciliarPalitagemDisparoUnidade(unidadeId)) {
    return { ok: true };
  }

  const temHistorico = await prisma.whatsapp_disparo_envio_registro.count({
    where: { unidade_id: unidadeId, situacao: "enviado" },
  });
  const temItemEnviado = await prisma.whatsapp_disparo_item.count({
    where: { unidade_id: unidadeId, situacao: "enviado" },
  });
  if (temHistorico > 0 || temItemEnviado > 0) {
    return { ok: false, motivo: "envio_sem_autor_palitagem" };
  }

  const cadastros = await loadFullOperationalCadastros();
  const config = await carregarConfigDisparoWhatsappDoPostgres();
  const candidatos = listarCandidatosDisparoWhatsapp(
    cadastros,
    hojeIso(),
    config.condominiosAtivos,
  );
  const candidato =
    candidatos.find((item) => item.unidadeId === unidadeId) ??
    candidatoDisparoFallbackUnidade(cadastros, unidadeId);
  if (!candidato) {
    return { ok: false, motivo: "sem_debito_ou_candidato" };
  }

  let usuarioId = opcoes?.usuarioId ?? null;
  if (usuarioId == null) {
    const vigente = await openAssignmentForUnit(unidadeId);
    usuarioId = vigente?.atendenteId ?? null;
  }
  if (usuarioId == null) {
    return { ok: false, motivo: "sem_autor" };
  }

  const agora = opcoes?.enviadoEm ?? new Date();
  const telefone =
    digitosTelefone(candidato.telefone).length >= 10
      ? digitosTelefone(candidato.telefone)
      : "0000000000";

  const lote = await prisma.whatsapp_disparo_lote.create({
    data: {
      situacao: "concluido",
      aprovado_por_usuario_id: usuarioId,
      aprovado_em: agora,
    },
  });

  const existente = await prisma.whatsapp_disparo_item.findUnique({
    where: { chave_idempotencia: candidato.idempotencyKey },
  });

  const item =
    existente != null
      ? await prisma.whatsapp_disparo_item.update({
          where: { id: existente.id },
          data: {
            lote_id: lote.id,
            unidade_id: candidato.unidadeId,
            debito_id: candidato.debitoId,
            telefone,
            incluido: true,
            situacao: "enviado",
            erro: null,
            enviado_em: agora,
            payload_resposta: {
              canal: "manual",
              usuarioId,
              retroativo: true,
            } as Prisma.InputJsonValue,
            nome_titular: candidato.titularName,
            nome_condominio: candidato.condominiumName,
            rotulo_unidade: candidato.unitLabel,
            dias_atraso: candidato.elapsedDays,
            referencia_debito: candidato.debtReference,
            variaveis_template: candidato.templateVariables as Prisma.InputJsonValue,
          },
        })
      : await prisma.whatsapp_disparo_item.create({
          data: {
            lote_id: lote.id,
            unidade_id: candidato.unidadeId,
            debito_id: candidato.debitoId,
            telefone,
            incluido: true,
            situacao: "enviado",
            chave_idempotencia: candidato.idempotencyKey,
            enviado_em: agora,
            payload_resposta: {
              canal: "manual",
              usuarioId,
              retroativo: true,
            } as Prisma.InputJsonValue,
            nome_titular: candidato.titularName,
            nome_condominio: candidato.condominiumName,
            rotulo_unidade: candidato.unitLabel,
            dias_atraso: candidato.elapsedDays,
            referencia_debito: candidato.debtReference,
            variaveis_template: candidato.templateVariables as Prisma.InputJsonValue,
          },
        });

  await registrarHistoricoEnvioDisparoWhatsapp(item, "enviado", null, agora);
  await registrarPalitagemEnvioDisparoWhatsapp(usuarioId, item, "manual", undefined, agora);
  invalidateServiceContextCache();
  return { ok: true };
}

export async function reconciliarPalitagensDisparoEnviadosRecentes() {
  const desde = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const idsUnidade = new Set<number>();
  const itens = await prisma.whatsapp_disparo_item.findMany({
    where: { situacao: "enviado", enviado_em: { gte: desde } },
    select: { unidade_id: true },
    distinct: ["unidade_id"],
    take: 200,
  });
  for (const row of itens) idsUnidade.add(row.unidade_id);

  try {
    const registros = await prisma.whatsapp_disparo_envio_registro.findMany({
      where: { situacao: "enviado", registrado_em: { gte: desde } },
      select: { unidade_id: true },
      distinct: ["unidade_id"],
      take: 200,
    });
    for (const row of registros) idsUnidade.add(row.unidade_id);
  } catch {
    /* tabela pode não existir em ambientes antigos */
  }

  for (const unidadeId of idsUnidade) {
    try {
      await reconciliarPalitagemDisparoUnidade(unidadeId);
    } catch (error) {
      console.warn(
        `[whatsapp-disparo] Falha ao reconciliar palitagem da unidade ${unidadeId}:`,
        error instanceof Error ? error.message : error,
      );
    }
  }
}

function linhaHistoricoDisparoWhatsapp(input: {
  id: number;
  itemId: number | null;
  telefone: string;
  situacao: string;
  erro: string | null;
  momento: Date | null;
  nome_titular: string | null;
  nome_condominio: string | null;
  rotulo_unidade: string | null;
  dias_atraso: number | null;
  referencia_debito: string | null;
  envioManual: boolean;
}) {
  const telefone = digitosTelefone(input.telefone);
  const podeReverter =
    input.envioManual && input.situacao === "enviado" && input.itemId != null && input.itemId > 0;
  const podeDevolverParaFila =
    (input.situacao === "falha" || input.situacao === "enviado") &&
    input.itemId != null &&
    input.itemId > 0;
  return {
    id: input.id,
    itemId: input.itemId,
    envioManual: input.envioManual,
    podeReverter,
    podeDevolverParaFila,
    telefone,
    email: "",
    responsavelId: null as number | null,
    vinculos: [] as VinculoDisparoItem[],
    incluido: true,
    status: input.situacao,
    erro: input.erro,
    enviadoEm: input.momento?.toISOString() ?? null,
    nomeTitular: input.nome_titular ?? "",
    nomeCondominio: input.nome_condominio ?? "",
    rotuloUnidade: input.rotulo_unidade ?? "",
    diasAtraso: input.dias_atraso ?? 0,
    referenciaDebito: input.referencia_debito ?? "",
  };
}

function deduplicarHistoricoDisparoPorChave<
  T extends { chave: string; momento: Date | null; id: number },
>(linhas: T[]) {
  const porChave = new Map<string, T>();
  for (const linha of linhas) {
    const atual = porChave.get(linha.chave);
    if (!atual) {
      porChave.set(linha.chave, linha);
      continue;
    }
    const tAtual = atual.momento?.getTime() ?? 0;
    const tNovo = linha.momento?.getTime() ?? 0;
    if (tNovo > tAtual || (tNovo === tAtual && linha.id > atual.id)) {
      porChave.set(linha.chave, linha);
    }
  }
  return [...porChave.values()].sort((a, b) => {
    const ta = a.momento?.getTime() ?? 0;
    const tb = b.momento?.getTime() ?? 0;
    if (tb !== ta) return tb - ta;
    return b.id - a.id;
  });
}

async function unidadeIdsEscopoDisparoWhatsapp(usuarioId?: number): Promise<Set<number> | null> {
  if (usuarioId == null) return null;
  const perm = await resolverPermissoesUsuario(usuarioId);
  if (!usuarioRestritoCarteiraDisparoWhatsapp(perm)) return null;
  const rows = await prisma.atribuicao_cobranca.findMany({
    where: { atendente_id: usuarioId, encerrado_em: null },
    select: { unidade_id: true },
  });
  return new Set(rows.map((row) => row.unidade_id));
}

export async function listarHistoricoEnvioDisparoWhatsapp(
  limit = LIMITE_HISTORICO_ENVIO_DISPARO_WHATSAPP,
  usuarioId?: number,
) {
  const limite = Math.min(Math.max(limit, 1), LIMITE_HISTORICO_ENVIO_DISPARO_WHATSAPP);
  const escopo = await unidadeIdsEscopoDisparoWhatsapp(usuarioId);
  if (escopo && escopo.size === 0) {
    return [];
  }
  const filtroUnidade = escopo ? { unidade_id: { in: [...escopo] } } : undefined;

  const linhasBrutas: Array<{
    chave: string;
    momento: Date | null;
    id: number;
    unidadeId: number;
    payload: ReturnType<typeof linhaHistoricoDisparoWhatsapp>;
  }> = [];

  try {
    const registros = await prisma.whatsapp_disparo_envio_registro.findMany({
      where: filtroUnidade,
      orderBy: { registrado_em: "desc" },
      take: limite * 3,
    });
    for (const row of registros) {
      const chave = row.chave_idempotencia?.trim() || `registro:${row.id}`;
      let itemId = row.item_id ?? null;
      let envioManual = false;
      if (itemId) {
        const itemRow = await prisma.whatsapp_disparo_item.findUnique({
          where: { id: itemId },
          select: { payload_resposta: true },
        });
        envioManual = payloadIndicaEnvioManualDisparoWhatsapp(itemRow?.payload_resposta ?? null);
      } else if (row.chave_idempotencia?.trim()) {
        const itemRow = await prisma.whatsapp_disparo_item.findUnique({
          where: { chave_idempotencia: row.chave_idempotencia.trim() },
          select: { id: true, payload_resposta: true },
        });
        if (itemRow) {
          itemId = itemRow.id;
          envioManual = payloadIndicaEnvioManualDisparoWhatsapp(itemRow.payload_resposta);
        }
      }
      linhasBrutas.push({
        chave,
        momento: row.registrado_em,
        id: row.id,
        unidadeId: row.unidade_id,
        payload: linhaHistoricoDisparoWhatsapp({
          id: row.id,
          itemId,
          telefone: row.telefone,
          situacao: row.situacao,
          erro: row.erro,
          momento: row.registrado_em,
          nome_titular: row.nome_titular,
          nome_condominio: row.nome_condominio,
          rotulo_unidade: row.rotulo_unidade,
          dias_atraso: row.dias_atraso,
          referencia_debito: row.referencia_debito,
          envioManual,
        }),
      });
    }
  } catch (error) {
    console.warn(
      "[whatsapp-disparo] Tabela de histórico indisponível; usando apenas itens enviados:",
      error instanceof Error ? error.message : error,
    );
  }

  const enviadosLegado = await prisma.whatsapp_disparo_item.findMany({
    where: { situacao: { in: ["enviado", "falha"] }, ...filtroUnidade },
    orderBy: [{ enviado_em: "desc" }, { id: "desc" }],
    take: limite,
    include: { lote: { select: { aprovado_em: true } } },
  });
  for (const row of enviadosLegado) {
    const momento =
      row.enviado_em ?? (row.situacao === "falha" ? row.lote.aprovado_em : null);
    linhasBrutas.push({
      chave: row.chave_idempotencia,
      momento,
      id: row.id,
      unidadeId: row.unidade_id,
      payload: linhaHistoricoDisparoWhatsapp({
        id: row.id,
        itemId: row.id,
        telefone: row.telefone,
        situacao: row.situacao,
        erro: row.erro,
        momento,
        nome_titular: row.nome_titular,
        nome_condominio: row.nome_condominio,
        rotulo_unidade: row.rotulo_unidade,
        dias_atraso: row.dias_atraso,
        referencia_debito: row.referencia_debito,
        envioManual: payloadIndicaEnvioManualDisparoWhatsapp(row.payload_resposta),
      }),
    });
  }

  const aguardandoPacote = await prisma.whatsapp_disparo_item.findMany({
    where: {
      incluido: true,
      situacao: "pendente_revisao",
      lote: { situacao: "enviando", aprovado_em: { not: null } },
      ...filtroUnidade,
    },
    include: { lote: { select: { aprovado_em: true } } },
  });
  for (const row of aguardandoPacote) {
    linhasBrutas.push({
      chave: row.chave_idempotencia,
      momento: row.lote.aprovado_em,
      id: row.id,
      unidadeId: row.unidade_id,
      payload: linhaHistoricoDisparoWhatsapp({
        id: row.id,
        itemId: row.id,
        telefone: row.telefone,
        situacao: "aguardando_pacote",
        erro: null,
        momento: row.lote.aprovado_em,
        nome_titular: row.nome_titular,
        nome_condominio: row.nome_condominio,
        rotulo_unidade: row.rotulo_unidade,
        dias_atraso: row.dias_atraso,
        referencia_debito: row.referencia_debito,
        envioManual: false,
      }),
    });
  }

  return deduplicarHistoricoDisparoPorChave(linhasBrutas)
    .slice(0, limite)
    .map((linha) => linha.payload);
}

export type DetalheTecnicoHistoricoEnvioDisparoWhatsapp = {
  log: Record<string, unknown>;
};

function assertUnidadeNoEscopoDisparoWhatsapp(
  unidadeId: number,
  escopo: Set<number> | null,
): void {
  if (escopo && !escopo.has(unidadeId)) {
    throw new IntegracaoWhatsappServiceError("Registro fora do seu escopo de disparo.", 403);
  }
}

/** Dados brutos do item/registro de histórico para suporte e diagnóstico na UI. */
export async function obterDetalheTecnicoHistoricoEnvioDisparoWhatsapp(opcoes: {
  usuarioId: number;
  historicoId: number;
  itemId?: number | null;
}): Promise<DetalheTecnicoHistoricoEnvioDisparoWhatsapp> {
  const historicoId = opcoes.historicoId;
  if (!Number.isInteger(historicoId) || historicoId <= 0) {
    throw new IntegracaoWhatsappServiceError("Registro de histórico inválido.", 400);
  }
  const escopo = await unidadeIdsEscopoDisparoWhatsapp(opcoes.usuarioId);

  let registro = await prisma.whatsapp_disparo_envio_registro.findUnique({
    where: { id: historicoId },
  });
  const itemIdInformado =
    opcoes.itemId != null && Number.isInteger(opcoes.itemId) && opcoes.itemId > 0
      ? opcoes.itemId
      : null;

  let item = itemIdInformado
    ? await prisma.whatsapp_disparo_item.findUnique({
        where: { id: itemIdInformado },
        include: { lote: { select: { id: true, situacao: true, gerado_em: true, aprovado_em: true } } },
      })
    : null;

  if (!item && registro?.item_id) {
    item = await prisma.whatsapp_disparo_item.findUnique({
      where: { id: registro.item_id },
      include: { lote: { select: { id: true, situacao: true, gerado_em: true, aprovado_em: true } } },
    });
  }

  if (!item && !registro) {
    item = await prisma.whatsapp_disparo_item.findUnique({
      where: { id: historicoId },
      include: { lote: { select: { id: true, situacao: true, gerado_em: true, aprovado_em: true } } },
    });
  }

  if (!registro && item) {
    registro = await prisma.whatsapp_disparo_envio_registro.findFirst({
      where: {
        OR: [
          { item_id: item.id },
          ...(item.chave_idempotencia?.trim()
            ? [{ chave_idempotencia: item.chave_idempotencia.trim() }]
            : []),
        ],
      },
      orderBy: { registrado_em: "desc" },
    });
  }

  if (!registro && !item) {
    throw new IntegracaoWhatsappServiceError("Registro de envio não encontrado.", 404);
  }

  const unidadeId = item?.unidade_id ?? registro!.unidade_id;
  assertUnidadeNoEscopoDisparoWhatsapp(unidadeId, escopo);

  const registrosRelacionados = await prisma.whatsapp_disparo_envio_registro.findMany({
    where: item
      ? {
          OR: [
            { item_id: item.id },
            ...(item.chave_idempotencia?.trim()
              ? [{ chave_idempotencia: item.chave_idempotencia.trim() }]
              : []),
          ],
        }
      : { id: registro!.id },
    orderBy: { registrado_em: "desc" },
    take: 20,
  });

  const log: Record<string, unknown> = {
    consulta: {
      historicoId,
      itemIdInformado,
    },
    registroPrincipal: registro,
    registrosRelacionados,
    itemFila: item,
    derivado: item
      ? {
          envioManual: payloadIndicaEnvioManualDisparoWhatsapp(item.payload_resposta),
          usuarioRegistroId: usuarioIdRegistroDisparoWhatsapp(item.payload_resposta),
        }
      : null,
  };

  return { log };
}

let manutencaoIntegracaoDisparoEmAndamento: Promise<void> | null = null;
let sincronizacaoCandidatosDisparoEmAndamento: Promise<unknown> | null = null;

function agendarSincronizacaoCandidatosDisparoWhatsapp() {
  if (sincronizacaoCandidatosDisparoEmAndamento) return;
  sincronizacaoCandidatosDisparoEmAndamento = sincronizarCandidatosDisparoWhatsapp()
    .catch((error) => {
      console.warn(
        "[whatsapp-disparo] Falha ao sincronizar candidatos em segundo plano:",
        error instanceof Error ? error.message : error,
      );
    })
    .finally(() => {
      sincronizacaoCandidatosDisparoEmAndamento = null;
    });
}

function agendarManutencaoIntegracaoDisparoWhatsapp() {
  if (manutencaoIntegracaoDisparoEmAndamento) return;
  manutencaoIntegracaoDisparoEmAndamento = executarManutencaoIntegracaoDisparoWhatsapp()
    .catch((error) => {
      console.warn(
        "[whatsapp-disparo] Manutenção de integração em segundo plano:",
        error instanceof Error ? error.message : error,
      );
    })
    .finally(() => {
      manutencaoIntegracaoDisparoEmAndamento = null;
    });
}

/** Chamadas externas (Meta) e envio de pacotes — não bloqueiam o GET do painel. */
async function executarManutencaoIntegracaoDisparoWhatsapp() {
  try {
    await recuperarLotesDisparoWhatsappTravados();
  } catch (error) {
    registrarErroSistema(
      ORIGEM_LOG_FLUXO_ENVIO_DISPARO_WHATSAPP,
      error,
      "recuperar lotes travados na manutenção",
    );
  }

  let config = await carregarConfigDisparoWhatsappDoPostgres();
  try {
    config = await alinharVariaveisOrdemComTemplateMetaDisparo(config);
  } catch (error) {
    console.warn(
      "[whatsapp-disparo] Falha ao alinhar variáveis com template Meta:",
      error instanceof Error ? error.message : error,
    );
  }
  try {
    config = await sincronizarStatusMensagemComMeta(config, { sync: false });
  } catch (error) {
    console.warn(
      "[whatsapp-disparo] Falha ao sincronizar mensagens com a Meta:",
      error instanceof Error ? error.message : error,
    );
  }
  try {
    await executarPacotesDisparoWhatsappPendentes();
  } catch (error) {
    console.warn(
      "[whatsapp-disparo] Falha ao continuar pacotes de envio:",
      error instanceof Error ? error.message : error,
    );
  }
  try {
    await reconciliarPalitagensDisparoEnviadosRecentes();
  } catch (error) {
    console.warn(
      "[whatsapp-disparo] Falha ao reconciliar palitagens de disparos enviados:",
      error instanceof Error ? error.message : error,
    );
  }
}

/** Sincronização completa (Meta, candidatos e pacotes) — uso no botão Atualizar candidatos. */
export async function executarManutencaoDisparoWhatsapp() {
  await executarManutencaoIntegracaoDisparoWhatsapp();
  try {
    return await sincronizarCandidatosDisparoWhatsapp();
  } catch (error) {
    console.warn(
      "[whatsapp-disparo] Falha ao sincronizar candidatos:",
      error instanceof Error ? error.message : error,
    );
    return { atualizados: 0 };
  }
}

export type ResumoFilaDisparoWhatsapp = {
  totalItens: number;
  totalIncluidos: number;
  grupos: Array<{
    nome: string;
    qtdUnidades: number;
    qtdIncluidos: number;
  }>;
};

function normalizarNomeCondominioDisparo(nome: string | null | undefined) {
  return (nome ?? "").trim() || "Sem condomínio";
}

/** Destinos já aprovados para envio aparecem no histórico, não na fila de revisão. */
function itemVisivelNaFilaRevisaoDisparoWhatsapp(
  item: { incluido: boolean; situacao: string },
  situacaoLote: string,
) {
  if (item.situacao !== "pendente_revisao") return false;
  if (situacaoLote === "enviando" && item.incluido) return false;
  return true;
}

function montarResumoFilaDisparo(
  itens: Array<{ incluido: boolean; nome_condominio: string | null }>,
): ResumoFilaDisparoWhatsapp {
  const mapa = new Map<string, { qtdUnidades: number; qtdIncluidos: number }>();
  let totalIncluidos = 0;
  for (const item of itens) {
    const nome = normalizarNomeCondominioDisparo(item.nome_condominio);
    const grupo = mapa.get(nome) ?? { qtdUnidades: 0, qtdIncluidos: 0 };
    grupo.qtdUnidades += 1;
    if (item.incluido) {
      grupo.qtdIncluidos += 1;
      totalIncluidos += 1;
    }
    mapa.set(nome, grupo);
  }
  const grupos = [...mapa.entries()]
    .map(([nome, stats]) => ({ nome, ...stats }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return {
    totalItens: itens.length,
    totalIncluidos,
    grupos,
  };
}

type MontarPainelDisparoWhatsappOpcoes = {
  usuarioId?: number;
  /** Só metadados da fila (grupos/contagens), sem enriquecer vínculos. */
  somenteResumo?: boolean;
  /** Enriquece apenas itens deste condomínio (nome salvo no item). */
  filtroCondominioNome?: string;
};

async function enriquecerItensDisparoWhatsapp(
  itensLote: Array<{
    id: number;
    lote_id: number;
    unidade_id: number;
    debito_id: number;
    telefone: string;
    incluido: boolean;
    situacao: string;
    chave_idempotencia: string;
    erro: string | null;
    enviado_em: Date | null;
    nome_titular: string | null;
    nome_condominio: string | null;
    rotulo_unidade: string | null;
    dias_atraso: number | null;
    referencia_debito: string | null;
    variaveis_template: unknown;
  }>,
) {
  const dadosPorUnidade = await dadosResponsaveisPorUnidades(itensLote.map((item) => item.unidade_id));

  const condominioPorUnidade = new Map<number, number>();
  if (itensLote.length > 0) {
    const unidadeIds = [...new Set(itensLote.map((item) => item.unidade_id))];
    const unidades = await prisma.unidade.findMany({
      where: { id: { in: unidadeIds } },
      select: { id: true, condominio_id: true },
    });
    for (const unidade of unidades) {
      condominioPorUnidade.set(unidade.id, unidade.condominio_id);
    }
  }

  return itensLote.map((item) => {
    const dados = dadosPorUnidade.get(item.unidade_id);
    const vinculos = dados?.vinculos ?? [];
    const candidatos = candidatosContatoDisparo(vinculos);
    const vinculoTitular = escolherVinculoDisparo(vinculos, item.nome_titular);
    const escolhido = vinculoTitular
      ? {
          responsavelId: vinculoTitular.responsavelId,
          nome: vinculoTitular.nome,
          email: vinculoTitular.email,
          telefone: vinculoTitular.telefone,
          whatsapp: vinculoTitular.whatsapp,
        }
      : dados?.contato
        ? {
            responsavelId: dados.contato.responsavelId,
            nome: dados.contato.nome,
            email: dados.contato.email,
            telefone: dados.contato.telefone,
            whatsapp: dados.contato.whatsapp,
          }
        : null;
    return mapItem(item, {
      email: escolhido?.email ?? "",
      telefone: escolhido?.whatsapp || escolhido?.telefone || "",
      responsavelId: escolhido?.responsavelId ?? null,
      nomeTitular: escolhido?.nome || item.nome_titular || "",
      vinculos: candidatos,
      condominioId: condominioPorUnidade.get(item.unidade_id) ?? 0,
    });
  });
}

async function montarPainelDisparoWhatsapp(
  config: DisparoWhatsappConfig,
  opcoes?: MontarPainelDisparoWhatsappOpcoes,
) {
  const lote = await prisma.whatsapp_disparo_lote.findFirst({
    where: { situacao: { in: ["em_revisao", "enviando"] } },
    orderBy: { gerado_em: "desc" },
    include: {
      itens: {
        where: { situacao: "pendente_revisao" },
        orderBy: { dias_atraso: "desc" },
      },
    },
  });
  const escopo = await unidadeIdsEscopoDisparoWhatsapp(opcoes?.usuarioId);
  const itensLoteBrutos = lote
    ? escopo
      ? lote.itens.filter((item) => escopo.has(item.unidade_id))
      : lote.itens
    : [];
  const situacaoLote = lote?.situacao ?? "";
  const itensLote = itensLoteBrutos.filter((item) =>
    itemVisivelNaFilaRevisaoDisparoWhatsapp(item, situacaoLote),
  );

  const resumoFila = itensLote.length > 0 ? montarResumoFilaDisparo(itensLote) : null;
  const filtroNome = opcoes?.filtroCondominioNome?.trim();
  const somenteResumo = opcoes?.somenteResumo === true;

  let itensParaEnriquecer = itensLote;
  if (somenteResumo && !filtroNome) {
    itensParaEnriquecer = [];
  } else if (filtroNome) {
    itensParaEnriquecer = itensLote.filter(
      (item) => normalizarNomeCondominioDisparo(item.nome_condominio) === filtroNome,
    );
  }

  const itens =
    itensParaEnriquecer.length > 0 ? await enriquecerItensDisparoWhatsapp(itensParaEnriquecer) : [];

  return {
    config,
    integracaoConfigurada: integracaoWhatsappConfigurada(),
    resumoFila,
    lote: lote
      ? {
          id: lote.id,
          status: lote.situacao,
          geradoEm: lote.gerado_em.toISOString(),
          itens,
        }
      : null,
  };
}

export type ObterPainelDisparoWhatsappOpcoes = {
  /** Quando true (padrão), dispara manutenção pesada sem bloquear a resposta do painel. */
  agendarManutencao?: boolean;
  /** Quando informado, a fila exibida ao atendente fica restrita à carteira vigente. */
  usuarioId?: number;
  /** Só metadados da fila (grupos/contagens), sem enriquecer vínculos. */
  somenteResumo?: boolean;
  /** Enriquece apenas itens deste condomínio (nome salvo no item). */
  filtroCondominioNome?: string;
};

export async function obterPainelDisparoWhatsapp(opcoes?: ObterPainelDisparoWhatsappOpcoes) {
  const agendar = opcoes?.agendarManutencao ?? true;
  if (agendar) {
    agendarManutencaoIntegracaoDisparoWhatsapp();
    agendarSincronizacaoCandidatosDisparoWhatsapp();
  }
  const config = await carregarConfigDisparoWhatsappDoPostgres();
  return montarPainelDisparoWhatsapp(config, opcoes);
}

async function obterOuCriarLoteEmRevisao() {
  const existente = await prisma.whatsapp_disparo_lote.findFirst({
    where: { situacao: "em_revisao" },
    orderBy: { gerado_em: "desc" },
  });
  if (existente) return existente;
  return prisma.whatsapp_disparo_lote.create({
    data: { situacao: "em_revisao" },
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

  const envioEmAndamento = await prisma.whatsapp_disparo_lote.findFirst({
    where: { situacao: "enviando" },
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
  const chavesLista = [...chavesElegiveis];

  const existentesPorChave = new Map<
    string,
    Awaited<ReturnType<typeof prisma.whatsapp_disparo_item.findFirst>>
  >();
  const jaEnviados = new Set<string>();
  if (chavesLista.length > 0) {
    const existentes = await prisma.whatsapp_disparo_item.findMany({
      where: { chave_idempotencia: { in: chavesLista } },
    });
    for (const row of existentes) {
      existentesPorChave.set(row.chave_idempotencia, row);
      if (row.situacao === "enviado") jaEnviados.add(row.chave_idempotencia);
    }
  }

  const lote = await obterOuCriarLoteEmRevisao();
  let atualizados = 0;

  for (const candidato of candidatos) {
    if (jaEnviados.has(candidato.idempotencyKey)) continue;

    const existente = existentesPorChave.get(candidato.idempotencyKey) ?? null;

    if (existente) {
      if (existente.situacao === "enviado") continue;
      const reentrada = existente.situacao === "excluido" || existente.situacao === "falha";
      const telefoneItemAntes = existente.telefone ?? "";
      const telefone = resolverTelefoneDisparoSincronizado(
        cadastros,
        candidato,
        telefoneItemAntes,
        reentrada,
      );
      const incluido = resolverIncluidoDisparoSincronizado({
        situacaoExistente: existente.situacao,
        incluidoExistente: existente.incluido,
        telefoneItemAntes,
        telefoneResolvido: telefone,
      });
      await prisma.whatsapp_disparo_item.update({
        where: { id: existente.id },
        data: {
          lote_id: lote.id,
          unidade_id: candidato.unidadeId,
          debito_id: candidato.debitoId,
          telefone,
          incluido: incluido,
          situacao: "pendente_revisao",
          nome_titular: candidato.titularName,
          nome_condominio: candidato.condominiumName,
          rotulo_unidade: candidato.unitLabel,
          dias_atraso: candidato.elapsedDays,
          referencia_debito: candidato.debtReference,
          variaveis_template: candidato.templateVariables,
          erro: null,
        },
      });
      atualizados += 1;
      continue;
    }

    const telefoneNovo = resolverTelefoneDisparoSincronizado(cadastros, candidato, "", false);
    const incluidoNovo = digitosTelefone(telefoneNovo).length >= 10;

    await prisma.whatsapp_disparo_item.create({
      data: {
        lote_id: lote.id,
        unidade_id: candidato.unidadeId,
        debito_id: candidato.debitoId,
        telefone: telefoneNovo,
        incluido: incluidoNovo,
        situacao: "pendente_revisao",
        chave_idempotencia: candidato.idempotencyKey,
        nome_titular: candidato.titularName,
        nome_condominio: candidato.condominiumName,
        rotulo_unidade: candidato.unitLabel,
        dias_atraso: candidato.elapsedDays,
        referencia_debito: candidato.debtReference,
        variaveis_template: candidato.templateVariables,
      },
    });
    atualizados += 1;
  }

  if (chavesLista.length > 0) {
    await prisma.whatsapp_disparo_item.updateMany({
      where: {
        lote_id: lote.id,
        situacao: "pendente_revisao",
        chave_idempotencia: { notIn: chavesLista },
      },
      data: { situacao: "excluido", incluido: false },
    });
  } else {
    await prisma.whatsapp_disparo_item.updateMany({
      where: { lote_id: lote.id, situacao: "pendente_revisao" },
      data: { situacao: "excluido", incluido: false },
    });
  }

  return { atualizados, loteId: lote.id };
}

function normalizarTextoTemplate(texto: string) {
  return texto.replace(/\s+/g, " ").trim();
}

function ordensVariaveisDisparoIguais(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((chave, indice) => chave === b[indice]);
}

async function alinharVariaveisOrdemComTemplateMetaDisparo(
  config: DisparoWhatsappConfig,
): Promise<DisparoWhatsappConfig> {
  if (!integracaoWhatsappConfigurada()) return config;

  const procId = PROCESSO_DISPARO_USADO_NA_FILA;
  let atual = config;
  let mudou = false;

  for (const [chaveConexao] of Object.entries(atual.mensagensPorConexao ?? {})) {
    const connectionId = connectionIdApiDisparoWhatsapp(chaveConexao);
    const mensagemProc = obterMensagemDisparoParaConexao(atual, connectionId, procId);
    const nomeTemplate = mensagemProc.templateName.trim();
    if (!nomeTemplate) continue;

    let templates: Awaited<ReturnType<typeof listarTemplatesIntegracaoWhatsapp>>;
    try {
      templates = await listarTemplatesIntegracaoWhatsapp({ connectionId, sync: false });
    } catch {
      continue;
    }

    const template = templates.find((item) => item.name === nomeTemplate);
    if (!template?.body?.trim()) continue;

    const ordem = ordemVariaveisParaCorpoMetaAprovado(template.body, mensagemProc.mensagem);
    if (ordem.length === 0) continue;

    const mensagemEditor = corpoMetaParaMensagemDisparo(template.body, ordem);
    const variaveisAtuais = obterVariaveisOrdemDisparoParaConexao(atual, connectionId);
    const variaveisAlteradas = !ordensVariaveisDisparoIguais(variaveisAtuais, ordem);
    const mensagemAlterada = mensagemProc.mensagem.trim() !== mensagemEditor.trim();
    if (!variaveisAlteradas && !mensagemAlterada) continue;

    atual = definirMensagemDisparoParaConexao(
      atual,
      chaveConexao,
      procId,
      {
        ...mensagemProc,
        mensagem: mensagemEditor,
        templateName: template.name,
        mensagemStatus: statusTemplateMetaWhatsappAprovado(template.status)
          ? "aprovada"
          : mensagemProc.mensagemStatus,
      },
      { variaveisOrdem: ordem, languageCode: template.language.trim() || undefined },
    );
    mudou = true;
  }

  if (!mudou) return config;
  return salvarConfigDisparoWhatsapp(normalizarDisparoWhatsappConfig(atual));
}

async function resolverTemplateMetaPeloTexto(
  mensagem: string,
  processoId: string,
  connectionId?: string,
) {
  const alvo = normalizarTextoTemplate(mensagem);
  if (!alvo) return null;
  const templates = await listarTemplatesIntegracaoWhatsapp({ connectionId, sync: false });
  if (processoId === PROCESSO_DISPARO_COBRANCA_PRAZO) {
    return buscarTemplateAprovadoCobrancaPrazoPorCorpo(templates, mensagem);
  }
  return (
    templates.find(
      (item) => statusTemplateAprovado(item.status) && normalizarTextoTemplate(item.body) === alvo,
    ) ?? null
  );
}

export type AtualizarConfigDisparoWhatsappPatch = Partial<DisparoWhatsappConfig> & {
  /** Processo cuja mensagem está sendo salva (não altera qual mensagem a fila usa). */
  processoEdicaoMensagem?: string;
  /** Connection id do WhatsApp (vazio = conexão padrão legada). */
  conexaoEdicaoMensagem?: string;
};

export async function atualizarConfigDisparoWhatsapp(
  patch: AtualizarConfigDisparoWhatsappPatch,
  contexto?: ContextoAuditoriaDisparo,
) {
  let atual = await carregarConfigDisparoWhatsappDoPostgres();
  const processoId =
    patch.processoEdicaoMensagem?.trim() ||
    (typeof patch.processoMensagemAtivo === "string" ? patch.processoMensagemAtivo.trim() : "") ||
    PROCESSO_DISPARO_USADO_NA_FILA;
  const conexaoChave = chaveConexaoConfigDisparoWhatsapp(patch.conexaoEdicaoMensagem);
  const connectionIdApi = connectionIdApiDisparoWhatsapp(conexaoChave);
  const mensagemAtual = obterMensagemDisparoParaConexao(atual, connectionIdApi, processoId);
  const dadosAnterioresConfig = contexto
    ? snapshotConfigDisparoAuditoria(atual, processoId, conexaoChave)
    : "";
  let condominiosAlterados = false;

  if (
    patch.templateName !== undefined &&
    processoId === PROCESSO_DISPARO_COBRANCA_PRAZO &&
    integracaoWhatsappConfigurada()
  ) {
    const nome = patch.templateName.trim();
    if (!nome) {
      atual = definirMensagemDisparoParaConexao(atual, conexaoChave, processoId, {
        mensagem: "",
        templateName: "",
        mensagemStatus: "rascunho",
      });
    } else {
      let templates: Awaited<ReturnType<typeof listarTemplatesIntegracaoWhatsapp>>;
      try {
        templates = await listarTemplatesIntegracaoWhatsapp({
          connectionId: connectionIdApi,
          sync: false,
        });
      } catch (error) {
        throw new IntegracaoWhatsappServiceError(
          error instanceof Error ? error.message : "Não foi possível listar templates na Meta.",
          502,
        );
      }
      const template = templates.find((item) => item.name === nome);
      if (!template) {
        throw new IntegracaoWhatsappServiceError("Template não encontrado na conta WhatsApp selecionada.", 400);
      }
      if (!statusTemplateMetaWhatsappVinculavelDisparo(template.status)) {
        throw new IntegracaoWhatsappServiceError(
          "Este template não pode ser vinculado (recusado, pausado ou indisponível na Meta).",
          400,
        );
      }
      const ordemTemplate = ordemVariaveisParaCorpoMetaAprovado(
        template.body,
        mensagemAtual.mensagem,
      );
      const ordem =
        ordemTemplate.length > 0
          ? ordemTemplate
          : obterVariaveisOrdemDisparoParaConexao(atual, connectionIdApi);
      atual = definirMensagemDisparoParaConexao(
        atual,
        conexaoChave,
        processoId,
        {
          mensagem: corpoMetaParaMensagemDisparo(template.body, ordem),
          templateName: template.name,
          mensagemStatus: mensagemStatusDisparoDeStatusMeta(template.status),
        },
        {
          variaveisOrdem: ordem,
          languageCode: template.language.trim() || undefined,
        },
      );
    }
  }

  if (patch.condominiosAtivos !== undefined || patch.conexoesPorCondominio !== undefined) {
    try {
      const aplicado = await aplicarCondominiosDisparoWhatsappAtivos(
        patch.condominiosAtivos ?? atual.condominiosAtivos,
        patch.conexoesPorCondominio ?? atual.conexoesPorCondominio,
      );
      atual = {
        ...atual,
        condominiosAtivos: aplicado.ids,
        conexoesPorCondominio: aplicado.conexoesPorCondominio,
      };
      condominiosAlterados = true;
    } catch (error) {
      throw new IntegracaoWhatsappServiceError(
        error instanceof Error ? error.message : "Não foi possível salvar os condomínios do disparo.",
        400,
      );
    }
  }

  if (patch.mensagem !== undefined && patch.templateName === undefined) {
    const textoEditor = patch.mensagem.trim();
    const { corpo: corpoMeta, ordemUsada } = prepararCorpoMetaDisparo(textoEditor);
    if (!textoEditor) {
      atual = definirMensagemDisparoParaConexao(atual, conexaoChave, processoId, {
        mensagem: "",
        templateName: "",
        mensagemStatus: "rascunho",
      });
    } else if (!integracaoWhatsappConfigurada()) {
      atual = definirMensagemDisparoParaConexao(atual, conexaoChave, processoId, {
        mensagem: textoEditor,
        templateName: "",
        mensagemStatus: "rascunho",
      });
    } else {
      const languageCode = obterLanguageCodeDisparoParaConexao(atual, connectionIdApi);
      const template = await resolverTemplateMetaPeloTexto(corpoMeta, processoId, connectionIdApi);
      if (template && statusTemplateAprovado(template.status)) {
        atual = definirMensagemDisparoParaConexao(
          atual,
          conexaoChave,
          processoId,
          {
            mensagem: textoEditor,
            templateName: template.name,
            mensagemStatus: "aprovada",
          },
          {
            variaveisOrdem: ordemUsada.length > 0 ? ordemUsada : undefined,
            languageCode: template.language.trim() || undefined,
          },
        );
      } else {
        const nome = gerarNomeTemplateDisparo(processoId);
        let criado;
        try {
          criado = await solicitarAprovacaoTemplateIntegracaoWhatsapp(
            {
              name: nome,
              body: corpoMeta,
              language: languageCode,
            },
            { connectionId: connectionIdApi },
          );
        } catch (error) {
          const msg = error instanceof Error ? error.message : "Falha ao enviar template para a Meta.";
          throw new IntegracaoWhatsappServiceError(msg, 502);
        }
        atual = definirMensagemDisparoParaConexao(
          atual,
          conexaoChave,
          processoId,
          {
            mensagem: textoEditor,
            templateName: criado.name?.trim() || nome,
            mensagemStatus: "em_aprovacao",
          },
          {
            variaveisOrdem: ordemUsada.length > 0 ? ordemUsada : undefined,
            languageCode: criado.language?.trim() || languageCode,
          },
        );
      }
    }
  }

  const salva = await salvarConfigDisparoWhatsapp(parseDisparoWhatsappConfig(atual));
  if (condominiosAlterados && salva.ativo) {
    await sincronizarCandidatosDisparoWhatsapp();
  }
  if (contexto) {
    const dadosNovosConfig = snapshotConfigDisparoAuditoria(salva, processoId, conexaoChave);
    if (dadosAnterioresConfig !== dadosNovosConfig) {
      await auditarDisparoWhatsapp(contexto, {
        entity: "whatsapp_disparo_config",
        recordId: "global",
        action: "UPDATE",
        previousData: dadosAnterioresConfig,
        newData: dadosNovosConfig,
        changedFields: "template,mensagem,condominios,conexoes",
      });
    }
  }
  return salva;
}

function resolverResponsavelIdAtualizacaoContatoDisparo(
  dados: DadosResponsaveisUnidadeDisparo | undefined,
  nomeTitular: string | null | undefined,
  responsavelIdExplicito?: number,
) {
  if (responsavelIdExplicito != null && responsavelIdExplicito > 0) {
    return responsavelIdExplicito;
  }
  const titular = (nomeTitular ?? "").trim().toLocaleLowerCase("pt-BR");
  const porNome = titular
    ? dados?.vinculos.find(
        (item) => item.nome.trim().toLocaleLowerCase("pt-BR") === titular,
      )?.responsavelId
    : undefined;
  return porNome ?? dados?.contato?.responsavelId ?? undefined;
}

async function unidadeIdsDoCondominioDisparo(condominioId: number) {
  const rows = await prisma.unidade.findMany({
    where: { condominio_id: condominioId },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

async function filtroItensDisparoPorCondominio(
  condominioId?: number | null,
): Promise<Pick<Prisma.whatsapp_disparo_itemWhereInput, "unidade_id"> | Record<string, never>> {
  if (condominioId == null) return {};
  const unidadeIds = await unidadeIdsDoCondominioDisparo(condominioId);
  if (unidadeIds.length === 0) return { unidade_id: { in: [-1] } };
  return { unidade_id: { in: unidadeIds } };
}

export async function alterarInclusaoMassaItensDisparoWhatsapp(
  modo: "incluir" | "excluir",
  contexto?: ContextoAuditoriaDisparo,
  opcoes?: { condominioId?: number },
) {
  const lote = await prisma.whatsapp_disparo_lote.findFirst({
    where: { situacao: "em_revisao" },
    orderBy: { gerado_em: "desc" },
  });
  if (!lote) throw new IntegracaoWhatsappServiceError("Não há lote em revisão.", 404);

  const filtroCondominio = await filtroItensDisparoPorCondominio(opcoes?.condominioId);
  const filtroBase = { lote_id: lote.id, situacao: "pendente_revisao" as const, ...filtroCondominio };

  if (modo === "excluir") {
    const resultado = await prisma.whatsapp_disparo_item.updateMany({
      where: { ...filtroBase, incluido: true },
      data: { incluido: false },
    });
    if (contexto && resultado.count > 0) {
      await auditarDisparoWhatsapp(contexto, {
        entity: "whatsapp_disparo_lote",
        recordId: String(lote.id),
        action: "UPDATE",
        previousData: "",
        newData: JSON.stringify({ loteId: lote.id, destinosDesmarcados: resultado.count }),
        changedFields: "destinos_revisao",
      });
    }
    return obterPainelDisparoWhatsapp({
      agendarManutencao: false,
      usuarioId: contexto?.usuarioId,
      somenteResumo: true,
    });
  }

  const itens = await prisma.whatsapp_disparo_item.findMany({
    where: { ...filtroBase, incluido: false },
    select: { id: true, telefone: true, unidade_id: true },
  });

  const precisamContato = itens.filter((item) => digitosTelefone(item.telefone).length < 10);
  const contatos =
    precisamContato.length > 0
      ? await contatoResponsavelPorUnidades(precisamContato.map((item) => item.unidade_id))
      : new Map<number, ContatoResponsavelDisparo>();

  const idsIncluir: number[] = [];
  for (const item of itens) {
    let tel = digitosTelefone(item.telefone);
    if (tel.length < 10) {
      const contato = contatos.get(item.unidade_id);
      tel = digitosTelefone(contato?.whatsapp || contato?.telefone || "");
    }
    if (tel.length >= 10) idsIncluir.push(item.id);
  }

  if (idsIncluir.length > 0) {
    await prisma.whatsapp_disparo_item.updateMany({
      where: { id: { in: idsIncluir }, lote_id: lote.id, situacao: "pendente_revisao" },
      data: { incluido: true },
    });
    if (contexto) {
      await auditarDisparoWhatsapp(contexto, {
        entity: "whatsapp_disparo_lote",
        recordId: String(lote.id),
        action: "UPDATE",
        previousData: "",
        newData: JSON.stringify({ loteId: lote.id, destinosMarcados: idsIncluir.length }),
        changedFields: "destinos_revisao",
      });
    }
  }

  return obterPainelDisparoWhatsapp({
    agendarManutencao: false,
    usuarioId: contexto?.usuarioId,
    somenteResumo: true,
  });
}

export async function atualizarItensDisparoWhatsapp(
  updates: Array<{
    id: number;
    incluido?: boolean;
    telefone?: string;
    email?: string;
    responsavelId?: number;
  }>,
  contexto?: ContextoAuditoriaDisparo,
) {
  const lote = await prisma.whatsapp_disparo_lote.findFirst({
    where: { situacao: "em_revisao" },
    orderBy: { gerado_em: "desc" },
  });
  if (!lote) throw new IntegracaoWhatsappServiceError("Não há lote em revisão.", 404);

  let itensAlterados = 0;
  for (const patch of updates) {
    const atual = await prisma.whatsapp_disparo_item.findFirst({
      where: { id: patch.id, lote_id: lote.id, situacao: "pendente_revisao" },
      select: { telefone: true, unidade_id: true, nome_titular: true },
    });
    if (!atual) continue;

    const dadosUnidade = await dadosResponsaveisPorUnidades([atual.unidade_id]);
    const dados = dadosUnidade.get(atual.unidade_id);
    let responsavelIdAlvo: number | undefined;
    let nomeTitular: string | undefined;

    if (patch.responsavelId !== undefined) {
      const candidatos = candidatosContatoDisparo(dados?.vinculos ?? []);
      const vinculo = candidatos.find((item) => item.responsavelId === patch.responsavelId);
      if (!vinculo) {
        throw new IntegracaoWhatsappServiceError(
          "Selecione um responsável vinculado a esta unidade.",
          400,
        );
      }
      responsavelIdAlvo = vinculo.responsavelId;
      nomeTitular = vinculo.nome;
    }

    let telefone: string | undefined;
    if (patch.telefone !== undefined) {
      telefone = digitosTelefone(patch.telefone);
      if (telefone.length > 0 && telefone.length < 10) {
        throw new IntegracaoWhatsappServiceError("Telefone inválido.", 400);
      }
    }

    if (patch.email !== undefined) {
      const email = normalizarEmailDisparo(patch.email);
      if (!emailDisparoValido(email)) {
        throw new IntegracaoWhatsappServiceError("E-mail inválido.", 400);
      }
      const responsavelIdEmail = resolverResponsavelIdAtualizacaoContatoDisparo(
        dados,
        nomeTitular ?? atual.nome_titular,
        responsavelIdAlvo ?? patch.responsavelId,
      );
      if (!responsavelIdEmail) {
        throw new IntegracaoWhatsappServiceError(
          "Unidade sem responsável para atualizar o e-mail.",
          400,
        );
      }
      await prisma.responsavel.update({
        where: { id: responsavelIdEmail },
        data: { email: email || null },
      });
    }

    if (telefone !== undefined) {
      const responsavelIdTelefone = resolverResponsavelIdAtualizacaoContatoDisparo(
        dados,
        nomeTitular ?? atual.nome_titular,
        responsavelIdAlvo ?? patch.responsavelId,
      );
      if (telefone.length >= 10) {
        if (!responsavelIdTelefone) {
          throw new IntegracaoWhatsappServiceError(
            "Unidade sem responsável para atualizar o WhatsApp.",
            400,
          );
        }
        const existenteResp = await prisma.responsavel.findUnique({
          where: { id: responsavelIdTelefone },
          select: { telefone: true },
        });
        const telefoneCadastro = digitosTelefone(existenteResp?.telefone ?? "");
        await prisma.responsavel.update({
          where: { id: responsavelIdTelefone },
          data: {
            telefone_whatsapp: telefone,
            ...(telefoneCadastro.length < 10 ? { telefone } : {}),
          },
        });
      } else if (responsavelIdTelefone) {
        await prisma.responsavel.update({
          where: { id: responsavelIdTelefone },
          data: { telefone_whatsapp: null },
        });
      }
    }

    if (patch.incluido === true) {
      const digitos =
        telefone !== undefined ? telefone : digitosTelefone(atual.telefone ?? "");
      if (digitos.length < 10) {
        throw new IntegracaoWhatsappServiceError(
          "Informe um WhatsApp válido antes de incluir este condômino.",
          400,
        );
      }
    }

    if (patch.incluido !== undefined || telefone !== undefined || nomeTitular !== undefined) {
      await prisma.whatsapp_disparo_item.updateMany({
        where: { id: patch.id, lote_id: lote.id, situacao: "pendente_revisao" },
        data: {
          ...(patch.incluido !== undefined ? { incluido: patch.incluido } : {}),
          ...(telefone !== undefined ? { telefone } : {}),
          ...(nomeTitular !== undefined ? { nome_titular: nomeTitular } : {}),
        },
      });
      itensAlterados += 1;
    } else if (patch.email !== undefined || patch.responsavelId !== undefined) {
      itensAlterados += 1;
    }
  }

  if (contexto && itensAlterados > 0) {
    await auditarDisparoWhatsapp(contexto, {
      entity: "whatsapp_disparo_lote",
      recordId: String(lote.id),
      action: "UPDATE",
      previousData: "",
      newData: JSON.stringify({ loteId: lote.id, itensRevisados: itensAlterados }),
      changedFields: "destinos_revisao",
    });
  }

  const primeiroId = updates.find((item) => Number.isInteger(item.id) && item.id > 0)?.id;
  let filtroCondominioNome: string | undefined;
  if (primeiroId) {
    const referencia = await prisma.whatsapp_disparo_item.findFirst({
      where: { id: primeiroId, lote_id: lote.id },
      select: { nome_condominio: true },
    });
    filtroCondominioNome = normalizarNomeCondominioDisparo(referencia?.nome_condominio);
  }

  return obterPainelDisparoWhatsapp({
    agendarManutencao: false,
    usuarioId: contexto?.usuarioId,
    somenteResumo: true,
    filtroCondominioNome,
  });
}

function usuarioVeCarteiraGeralDisparo(userId: number, cadastros: Cadastros) {
  const perm = permissoesDoUsuarioId(userId, cadastros);
  return temPermissao(perm, "usuarios", "criar");
}

/** Gestor/admin aprova o lote; palitagem fica no RE da carteira vigente para refletir no painel do atendente. */
async function resolverUsuarioPalitagemDisparoWhatsapp(
  unidadeId: number,
  usuarioAprovadorId: number,
): Promise<number> {
  const cadastros = await getCadastrosEscopo();
  if (usuarioVeCarteiraGeralDisparo(usuarioAprovadorId, cadastros)) {
    const vigente = await openAssignmentForUnit(unidadeId);
    if (vigente?.atendenteId) return vigente.atendenteId;
  }
  return usuarioAprovadorId;
}

function isoDataHoraDisparo(momento: Date | null | undefined): string | undefined {
  if (!momento) return undefined;
  return momento.toISOString();
}

async function registrarPalitagemEnvioDisparoWhatsapp(
  usuarioId: number,
  item: {
    unidade_id: number;
    nome_condominio: string | null;
    rotulo_unidade: string | null;
    referencia_debito: string | null;
    enviado_em?: Date | null;
  },
  origem: "manual" | "automatico",
  meta?: { ip?: string; userAgent?: string },
  momentoEnvio?: Date | null,
) {
  const unidade = await prisma.unidade.findUnique({
    where: { id: item.unidade_id },
    select: { condominio_id: true },
  });
  if (!unidade) return;

  const dadosUnidade = await dadosResponsaveisPorUnidades([item.unidade_id]);
  const contato = dadosUnidade.get(item.unidade_id)?.contato;
  const rotulo = item.rotulo_unidade?.trim() || "unidade";
  const condominio = item.nome_condominio?.trim() ?? "";
  const referencia = item.referencia_debito?.trim() ?? "";
  const intro =
    origem === "manual"
      ? "WhatsApp manual a partir do disparo de cobrança."
      : "WhatsApp automático (disparo de cobrança via template Meta).";
  const descricao = [
    intro,
    condominio ? `Condomínio ${condominio}.` : "",
    `Unidade ${rotulo}.`,
    referencia ? `Referência ${referencia}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const autorPalitagem =
    origem === "automatico"
      ? await resolverUsuarioPalitagemDisparoWhatsapp(item.unidade_id, usuarioId)
      : usuarioId;

  const enviadoEm = momentoEnvio ?? item.enviado_em ?? null;
  const dataHoraEnvio = isoDataHoraDisparo(enviadoEm);
  try {
    await criarAtendimentoRegistroDisparoWhatsapp(
      autorPalitagem,
      {
        condominioId: unidade.condominio_id,
        unidadeId: item.unidade_id,
        responsavelId: contato?.responsavelId ?? null,
        canal: "WhatsApp",
        respondeu: "Não",
        status: "Pendente",
        assunto: ASSUNTO_PALITAGEM_DISPARO_WHATSAPP,
        descricao,
        dataProximaAcao: dataHoraEnvio ?? "",
      },
      { dataHora: dataHoraEnvio, meta },
    );
  } catch (error) {
    if (error instanceof AtendimentoServiceError && error.status === 409) return;
    console.warn(
      `[whatsapp-disparo] Não foi possível registrar palitagem do envio ${origem}:`,
      error instanceof Error ? error.message : error,
    );
  }
}

function filtroHistoricoEnvioDisparoItem(item: { id: number; chave_idempotencia: string | null }) {
  return {
    OR: [
      { item_id: item.id },
      ...(item.chave_idempotencia?.trim()
        ? [{ chave_idempotencia: item.chave_idempotencia.trim() }]
        : []),
    ],
  };
}

async function resolverLoteIdParaDevolverItemDisparo(loteIdAtual: number): Promise<number> {
  const loteEmRevisao = await prisma.whatsapp_disparo_lote.findFirst({
    where: { situacao: "em_revisao" },
    orderBy: { gerado_em: "desc" },
    select: { id: true },
  });
  if (loteEmRevisao) return loteEmRevisao.id;

  const loteAtual = await prisma.whatsapp_disparo_lote.findUnique({
    where: { id: loteIdAtual },
    select: { id: true, situacao: true },
  });
  if (!loteAtual) {
    throw new IntegracaoWhatsappServiceError("Lote do disparo não encontrado.", 404);
  }
  if (loteAtual.situacao === "em_revisao" || loteAtual.situacao === "enviando") {
    return loteAtual.id;
  }
  await prisma.whatsapp_disparo_lote.update({
    where: { id: loteAtual.id },
    data: { situacao: "em_revisao" },
  });
  return loteAtual.id;
}

async function removerPalitagemEnvioManualDisparoWhatsapp(
  item: { unidade_id: number; enviado_em: Date | null },
  usuarioId: number,
  meta?: { ip?: string; userAgent?: string },
) {
  const base = item.enviado_em ?? new Date();
  const inicio = new Date(base.getTime() - 10 * 60 * 1000);
  const fim = new Date(base.getTime() + 10 * 60 * 1000);
  const candidatos = await prisma.atendimento.findMany({
    where: {
      unidade_id: item.unidade_id,
      canal: "WhatsApp",
      descricao: { contains: "WhatsApp manual a partir do disparo de cobrança" },
      data_hora: { gte: inicio, lte: fim },
    },
    orderBy: { data_hora: "desc" },
    take: 3,
  });
  const alvo =
    candidatos.length === 0
      ? null
      : candidatos.reduce((melhor, atual) => {
          if (!item.enviado_em) return atual;
          const diffAtual = Math.abs(atual.data_hora.getTime() - item.enviado_em.getTime());
          const diffMelhor = Math.abs(melhor.data_hora.getTime() - item.enviado_em.getTime());
          return diffAtual < diffMelhor ? atual : melhor;
        });
  if (!alvo) return;

  await deleteServiceTicket(alvo.id);
  await writeAuditLog({
    entity: "service_ticket",
    recordId: alvo.id,
    action: "DELETE",
    previousData: alvo.assunto ?? alvo.canal ?? "Disparo de cobrança",
    newData: "",
    changedFields: "registro,reversao_envio_manual_disparo",
    userId: usuarioId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
}

/**
 * Desfaz um envio manual registrado por engano: volta o item à fila, remove o histórico e a palitagem
 * gerada pelo disparo.
 */
export async function reverterEnvioManualDisparoWhatsapp(
  itemId: number,
  opcoes?: { usuarioId?: number; meta?: { ip?: string; userAgent?: string } },
) {
  if (!Number.isInteger(itemId) || itemId <= 0) {
    throw new IntegracaoWhatsappServiceError("Item inválido.", 400);
  }
  const usuarioId = opcoes?.usuarioId;
  if (usuarioId == null) {
    throw new IntegracaoWhatsappServiceError("Usuário não informado.", 401);
  }

  const escopo = await unidadeIdsEscopoDisparoWhatsapp(usuarioId);
  const item = await prisma.whatsapp_disparo_item.findUnique({ where: { id: itemId } });
  if (!item) throw new IntegracaoWhatsappServiceError("Item não encontrado.", 404);
  if (escopo && !escopo.has(item.unidade_id)) {
    throw new IntegracaoWhatsappServiceError("Item fora do seu escopo de disparo.", 403);
  }
  if (item.situacao !== "enviado") {
    throw new IntegracaoWhatsappServiceError("Só é possível reverter envios marcados como enviados.", 409);
  }
  if (!payloadIndicaEnvioManualDisparoWhatsapp(item.payload_resposta)) {
    throw new IntegracaoWhatsappServiceError(
      "Este envio não foi registrado como manual; use o suporte para ajustes de envio automático.",
      409,
    );
  }

  const loteDestinoId = await resolverLoteIdParaDevolverItemDisparo(item.lote_id);
  const enviadoEmAnterior = item.enviado_em;

  await prisma.$transaction([
    prisma.whatsapp_disparo_envio_registro.deleteMany({
      where: filtroHistoricoEnvioDisparoItem(item),
    }),
    prisma.whatsapp_disparo_item.update({
      where: { id: item.id },
      data: {
        lote_id: loteDestinoId,
        incluido: true,
        situacao: "pendente_revisao",
        erro: null,
        enviado_em: null,
        payload_resposta: Prisma.DbNull,
      },
    }),
  ]);

  await removerPalitagemEnvioManualDisparoWhatsapp(
    { unidade_id: item.unidade_id, enviado_em: enviadoEmAnterior },
    usuarioId,
    opcoes?.meta,
  );

  return obterPainelDisparoWhatsapp({ agendarManutencao: false, usuarioId });
}

/**
 * Remove um envio do histórico (falha ou enviado) e devolve o item à fila em revisão para nova tentativa.
 */
export async function devolverFalhaDisparoParaFilaWhatsapp(
  itemId: number,
  opcoes?: { usuarioId?: number; meta?: { ip?: string; userAgent?: string } },
) {
  if (!Number.isInteger(itemId) || itemId <= 0) {
    throw new IntegracaoWhatsappServiceError("Item inválido.", 400);
  }
  const usuarioId = opcoes?.usuarioId;
  if (usuarioId == null) {
    throw new IntegracaoWhatsappServiceError("Usuário não informado.", 401);
  }

  const escopo = await unidadeIdsEscopoDisparoWhatsapp(usuarioId);
  const item = await prisma.whatsapp_disparo_item.findUnique({ where: { id: itemId } });
  if (!item) throw new IntegracaoWhatsappServiceError("Item não encontrado.", 404);
  if (escopo && !escopo.has(item.unidade_id)) {
    throw new IntegracaoWhatsappServiceError("Item fora do seu escopo de disparo.", 403);
  }
  if (
    item.situacao !== "falha" &&
    item.situacao !== "enviado" &&
    item.situacao !== "excluido" &&
    item.situacao !== "pendente_revisao"
  ) {
    throw new IntegracaoWhatsappServiceError(
      "Este destino não pode ser devolvido à fila a partir do histórico.",
      409,
    );
  }

  const loteDestinoId = await resolverLoteIdParaDevolverItemDisparo(item.lote_id);
  const situacaoAnterior = item.situacao;
  const enviadoEmAnterior = item.enviado_em;
  const envioManual = payloadIndicaEnvioManualDisparoWhatsapp(item.payload_resposta);
  const jaEstavaNaFila =
    item.situacao === "pendente_revisao" &&
    item.incluido &&
    item.lote_id === loteDestinoId &&
    item.erro == null &&
    item.enviado_em == null;

  if (jaEstavaNaFila) {
    await prisma.whatsapp_disparo_envio_registro.deleteMany({
      where: filtroHistoricoEnvioDisparoItem(item),
    });
  } else {
    await prisma.$transaction([
      prisma.whatsapp_disparo_envio_registro.deleteMany({
        where: filtroHistoricoEnvioDisparoItem(item),
      }),
      prisma.whatsapp_disparo_item.update({
        where: { id: item.id },
        data: {
          lote_id: loteDestinoId,
          incluido: true,
          situacao: "pendente_revisao",
          erro: null,
          enviado_em: null,
          payload_resposta: Prisma.DbNull,
        },
      }),
    ]);
  }

  if (situacaoAnterior === "enviado" && envioManual) {
    await removerPalitagemEnvioManualDisparoWhatsapp(
      { unidade_id: item.unidade_id, enviado_em: enviadoEmAnterior },
      usuarioId,
      opcoes?.meta,
    );
  }

  await auditarDisparoWhatsapp(
    { usuarioId, meta: opcoes?.meta },
    {
      entity: "whatsapp_disparo_item",
      recordId: String(item.id),
      action: "UPDATE",
      previousData: JSON.stringify({ situacao: situacaoAnterior, unidadeId: item.unidade_id }),
      newData: JSON.stringify({
        situacao: "pendente_revisao",
        devolvidoDaFalha: true,
        jaEstavaNaFila,
      }),
      changedFields: jaEstavaNaFila ? "limpar_historico_falha" : "devolver_fila_falha",
    },
  );

  return obterPainelDisparoWhatsapp({ agendarManutencao: false, usuarioId });
}

/** Marca o item da fila como enviado pelo atalho manual (wa.me) e grava o histórico. */
export async function registrarEnvioManualDisparoWhatsapp(
  itemId: number,
  opcoes?: {
    telefone?: string;
    usuarioId?: number;
    confirmado?: boolean;
    meta?: { ip?: string; userAgent?: string };
  },
) {
  if (opcoes?.confirmado !== true) {
    throw new IntegracaoWhatsappServiceError(
      "Confirme no sistema que a mensagem foi enviada no WhatsApp antes de registrar.",
      400,
    );
  }

  if (!Number.isInteger(itemId) || itemId <= 0) {
    throw new IntegracaoWhatsappServiceError("Item inválido.", 400);
  }

  const item = await prisma.whatsapp_disparo_item.findUnique({ where: { id: itemId } });
  if (!item) throw new IntegracaoWhatsappServiceError("Item não encontrado.", 404);

  if (item.situacao === "enviado") {
    return obterPainelDisparoWhatsapp({ agendarManutencao: false, usuarioId: opcoes?.usuarioId });
  }
  if (item.situacao !== "pendente_revisao" && item.situacao !== "falha") {
    throw new IntegracaoWhatsappServiceError(
      "Este destino não está disponível para envio manual.",
      409,
    );
  }

  const telefone = digitosTelefone(opcoes?.telefone ?? item.telefone);
  if (telefone.length < 10) {
    throw new IntegracaoWhatsappServiceError(
      "Informe um WhatsApp válido antes de registrar o envio.",
      400,
    );
  }

  const agora = new Date();
  const atualizado = await prisma.whatsapp_disparo_item.update({
    where: { id: item.id },
    data: {
      telefone,
      incluido: true,
      situacao: "enviado",
      erro: null,
      enviado_em: agora,
      payload_resposta: {
        canal: "manual",
        ...(opcoes?.usuarioId != null ? { usuarioId: opcoes.usuarioId } : {}),
      } as Prisma.InputJsonValue,
    },
  });
  await registrarHistoricoEnvioDisparoWhatsapp(atualizado, "enviado", null, agora);

  let autorPalitagem = opcoes?.usuarioId ?? null;
  if (autorPalitagem == null) {
    const vigente = await openAssignmentForUnit(atualizado.unidade_id);
    autorPalitagem = vigente?.atendenteId ?? null;
  }
  if (autorPalitagem != null) {
    await registrarPalitagemEnvioDisparoWhatsapp(
      autorPalitagem,
      atualizado,
      "manual",
      opcoes?.meta,
      agora,
    );
  }

  const restantes = await prisma.whatsapp_disparo_item.count({
    where: { lote_id: item.lote_id, incluido: true, situacao: "pendente_revisao" },
  });
  if (restantes === 0) {
    await prisma.whatsapp_disparo_lote.updateMany({
      where: { id: item.lote_id, situacao: "enviando" },
      data: { situacao: "concluido" },
    });
  }

  if (opcoes?.usuarioId) {
    await auditarDisparoWhatsapp(
      { usuarioId: opcoes.usuarioId, meta: opcoes.meta },
      {
        entity: "whatsapp_disparo_item",
        recordId: String(item.id),
        action: "UPDATE",
        previousData: JSON.stringify({ situacao: item.situacao }),
        newData: JSON.stringify({ situacao: "enviado", canal: "manual", unidadeId: item.unidade_id }),
        changedFields: "envio_manual",
      },
    );
  }

  return obterPainelDisparoWhatsapp({ agendarManutencao: false, usuarioId: opcoes?.usuarioId });
}

export async function cancelarLoteDisparoWhatsapp(contexto?: ContextoAuditoriaDisparo) {
  const lote = await prisma.whatsapp_disparo_lote.findFirst({
    where: { situacao: "em_revisao" },
    orderBy: { gerado_em: "desc" },
  });
  if (!lote) return null;
  await prisma.$transaction([
    prisma.whatsapp_disparo_item.updateMany({
      where: { lote_id: lote.id, situacao: "pendente_revisao" },
      data: { situacao: "excluido", incluido: false },
    }),
    prisma.whatsapp_disparo_lote.update({
      where: { id: lote.id },
      data: { situacao: "cancelado" },
    }),
  ]);
  if (contexto) {
    await auditarDisparoWhatsapp(contexto, {
      entity: "whatsapp_disparo_lote",
      recordId: String(lote.id),
      action: "UPDATE",
      previousData: JSON.stringify({ situacao: "em_revisao" }),
      newData: JSON.stringify({ situacao: "cancelado" }),
      changedFields: "situacao,cancelamento",
    });
  }
  return lote.id;
}

async function primeiroNomeColaboradorDisparo(usuario_id: number) {
  const row = await prisma.usuario.findUnique({ where: { id: usuario_id }, select: { nome: true } });
  return primeiroNomeColaboradorExibidoDisparoWhatsapp(row?.nome);
}

function exigirMensagemDisparoAprovadaParaConexao(
  config: DisparoWhatsappConfig,
  connectionId: string | undefined,
  rotuloConexao?: string,
) {
  const prefixo = rotuloConexao ? `${rotuloConexao}: ` : "";
  const mensagemProc = obterMensagemDisparoParaConexao(
    config,
    connectionId,
    PROCESSO_DISPARO_USADO_NA_FILA,
  );
  if (!mensagemProc.mensagem.trim() || !mensagemProc.templateName.trim()) {
    throw new IntegracaoWhatsappServiceError(
      `${prefixo}Configure o template deste WhatsApp em Configuração → Mensagens antes de enviar.`,
      400,
    );
  }
  if (mensagemProc.mensagemStatus === "em_aprovacao") {
    throw new IntegracaoWhatsappServiceError(
      `${prefixo}O template deste WhatsApp ainda está em aprovação na Meta.`,
      409,
    );
  }
  if (mensagemProc.mensagemStatus !== "aprovada") {
    throw new IntegracaoWhatsappServiceError(
      `${prefixo}Salve um template aprovado na Meta para este WhatsApp antes de enviar.`,
      400,
    );
  }
}

async function exigirTemplateSelecionadoAprovadoNaMeta(
  config: DisparoWhatsappConfig,
  connectionId: string | undefined,
  rotuloConexao?: string,
) {
  const prefixo = rotuloConexao ? `${rotuloConexao}: ` : "";
  const mensagemProc = obterMensagemDisparoParaConexao(
    config,
    connectionId,
    PROCESSO_DISPARO_USADO_NA_FILA,
  );
  const templateName = mensagemProc.templateName.trim();
  const languageCode = obterLanguageCodeDisparoParaConexao(config, connectionId);
  let templates: Awaited<ReturnType<typeof listarTemplatesIntegracaoWhatsapp>>;
  try {
    templates = await listarTemplatesIntegracaoWhatsapp({ connectionId, sync: true });
  } catch (error) {
    console.warn(
      "[whatsapp-disparo] Listagem Meta indisponível; o envio segue com o template selecionado:",
      error instanceof Error ? error.message : error,
    );
    return;
  }
  if (!templateMetaAprovadoParaEnvioDisparo(templates, templateName, languageCode)) {
    throw new IntegracaoWhatsappServiceError(
      `${prefixo}O template selecionado (${templateName}) não está aprovado nesta conta WhatsApp. Abra Configuração → Mensagens, escolha um template desta conta e use "Usar template" antes de enviar.`,
      409,
    );
  }
}

async function validarConfigParaEnvioDisparoWhatsapp(opcoes?: {
  chavesConexao?: string[];
}) {
  let config = await carregarConfigDisparoWhatsappDoPostgres();
  config = await alinharVariaveisOrdemComTemplateMetaDisparo(config);
  config = await sincronizarStatusMensagemComMeta(config, { sync: true });
  if (!integracaoWhatsappConfigurada()) {
    throw new IntegracaoWhatsappServiceError("Integração com o assistente WhatsApp não configurada.", 503);
  }

  const chaves =
    opcoes?.chavesConexao?.length && opcoes.chavesConexao.length > 0
      ? [...new Set(opcoes.chavesConexao)]
      : [CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP];

  for (const chave of chaves) {
    const connectionId = connectionIdApiDisparoWhatsapp(chave);
    const rotulo =
      chave === CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP
        ? "WhatsApp padrão"
        : `WhatsApp ${chave}`;
    exigirMensagemDisparoAprovadaParaConexao(config, connectionId, rotulo);
    await exigirTemplateSelecionadoAprovadoNaMeta(config, connectionId, rotulo);
  }
  return config;
}

async function finalizarSituacaoLoteDisparoWhatsapp(loteId: number) {
  const lote = await prisma.whatsapp_disparo_lote.findUnique({
    where: { id: loteId },
    select: { condominio_escopo_id: true },
  });
  const filtroCondominio = await filtroItensDisparoPorCondominio(lote?.condominio_escopo_id ?? null);
  const filtroPendente = { lote_id: loteId, situacao: "pendente_revisao" as const, ...filtroCondominio };

  const restantesIncluidos = await prisma.whatsapp_disparo_item.count({
    where: { ...filtroPendente, incluido: true },
  });
  const outrosPendentesFila = await prisma.whatsapp_disparo_item.count({
    where: { lote_id: loteId, situacao: "pendente_revisao" },
  });

  if (restantesIncluidos > 0) {
    await prisma.whatsapp_disparo_lote.update({
      where: { id: loteId },
      data: { situacao: "enviando" },
    });
    return "enviando" as const;
  }

  const proximaSituacao =
    outrosPendentesFila > 0 ? ("em_revisao" as const) : ("concluido" as const);
  await prisma.whatsapp_disparo_lote.update({
    where: { id: loteId },
    data:
      proximaSituacao === "em_revisao"
        ? {
            situacao: "em_revisao",
            aprovado_por_usuario_id: null,
            aprovado_em: null,
            condominio_escopo_id: null,
          }
        : { situacao: "concluido", condominio_escopo_id: null },
  });
  logFluxoEnvioDisparoWhatsapp(
    "info",
    `Lote ${loteId} → ${proximaSituacao} (${outrosPendentesFila} destino(s) ainda na fila de revisão)`,
  );
  return proximaSituacao;
}

async function recuperarLotesDisparoWhatsappTravados() {
  const lotes = await prisma.whatsapp_disparo_lote.findMany({
    where: { situacao: "enviando" },
  });

  for (const lote of lotes) {
    const pendenteIncluido = await prisma.whatsapp_disparo_item.count({
      where: { lote_id: lote.id, incluido: true, situacao: "pendente_revisao" },
    });

    if (pendenteIncluido === 0) {
      await finalizarSituacaoLoteDisparoWhatsapp(lote.id);
      continue;
    }

    if (!lote.aprovado_em) {
      await prisma.whatsapp_disparo_lote.update({
        where: { id: lote.id },
        data: {
          situacao: "em_revisao",
          aprovado_por_usuario_id: null,
          aprovado_em: null,
          condominio_escopo_id: null,
        },
      });
      logFluxoEnvioDisparoWhatsapp("aviso", `Lote ${lote.id} revertido (enviando sem aprovação registrada)`);
      continue;
    }

    if (pacotesDisparoWhatsappEmExecucao.has(lote.id)) continue;

    const idadeMs = Date.now() - lote.aprovado_em.getTime();
    if (idadeMs < TEMPO_LOTE_ENVIANDO_TRAVADO_MS) continue;

    const algumProcessado = await prisma.whatsapp_disparo_item.findFirst({
      where: {
        lote_id: lote.id,
        OR: [{ enviado_em: { not: null } }, { situacao: { in: ["enviado", "falha"] } }],
      },
      select: { id: true },
    });

    if (!algumProcessado) {
      await prisma.whatsapp_disparo_lote.update({
        where: { id: lote.id },
        data: {
          situacao: "em_revisao",
          aprovado_por_usuario_id: null,
          aprovado_em: null,
          condominio_escopo_id: null,
        },
      });
      logFluxoEnvioDisparoWhatsapp(
        "aviso",
        `Lote ${lote.id} revertido para em_revisao após ${Math.round(idadeMs / 1000)}s sem progresso (${pendenteIncluido} selecionado(s) pendente(s))`,
      );
      continue;
    }

    const usuarioId = lote.aprovado_por_usuario_id;
    if (usuarioId) {
      logFluxoEnvioDisparoWhatsapp("info", `Tentando destravar pacote pendente do lote ${lote.id}`);
      await executarEnvioPacoteDisparoWhatsapp(lote.id, usuarioId, { origem: "recuperacao-travado" });
    }
  }
}

type OrigemExecucaoPacoteDisparoWhatsapp = "aprovar" | "recuperacao-travado" | "manutencao-pacotes";

async function executarEnvioPacoteDisparoWhatsapp(
  loteId: number,
  usuarioId: number,
  contexto: { origem: OrigemExecucaoPacoteDisparoWhatsapp },
) {
  if (pacotesDisparoWhatsappEmExecucao.has(loteId)) {
    logFluxoEnvioDisparoWhatsapp(
      "info",
      `Pacote do lote ${loteId} ignorado (já em execução, origem=${contexto.origem})`,
    );
    return null;
  }

  pacotesDisparoWhatsappEmExecucao.add(loteId);
  logFluxoEnvioDisparoWhatsapp(
    "info",
    `Início do pacote — lote ${loteId}, origem=${contexto.origem}, usuário ${usuarioId}`,
  );

  try {
    const resultado = await enviarPacoteDisparoWhatsapp(loteId, usuarioId);
    logFluxoEnvioDisparoWhatsapp(
      "info",
      `Pacote concluído — lote ${loteId}: enviados=${resultado.enviados}, falhas=${resultado.falhas}, restantes=${resultado.restantes}`,
    );
    return resultado;
  } catch (error) {
    registrarErroSistema(
      ORIGEM_LOG_FLUXO_ENVIO_DISPARO_WHATSAPP,
      error,
      `pacote lote ${loteId} origem=${contexto.origem}`,
    );
    await prisma.whatsapp_disparo_lote.update({
      where: { id: loteId },
      data: {
        situacao: "em_revisao",
        aprovado_por_usuario_id: null,
        aprovado_em: null,
        condominio_escopo_id: null,
      },
    });
    logFluxoEnvioDisparoWhatsapp("erro", `Lote ${loteId} revertido para em_revisao após falha no pacote`);
    throw error;
  } finally {
    pacotesDisparoWhatsappEmExecucao.delete(loteId);
  }
}

async function enviarPacoteDisparoWhatsapp(loteId: number, usuario_id: number) {
  const lote = await prisma.whatsapp_disparo_lote.findUnique({
    where: { id: loteId },
    select: { condominio_escopo_id: true },
  });
  const filtroCondominio = await filtroItensDisparoPorCondominio(lote?.condominio_escopo_id ?? null);
  const itens = await prisma.whatsapp_disparo_item.findMany({
    where: { lote_id: loteId, incluido: true, situacao: "pendente_revisao", ...filtroCondominio },
    orderBy: { id: "asc" },
    take: TAMANHO_PACOTE_ENVIO_DISPARO_WHATSAPP,
  });

  if (itens.length === 0) {
    await finalizarSituacaoLoteDisparoWhatsapp(loteId);
    return { enviados: 0, falhas: 0, restantes: 0, emAndamento: false };
  }

  logFluxoEnvioDisparoWhatsapp(
    "info",
    `Assistente — lote ${loteId}: ${itens.length} mensagem(ns) no pacote (ids ${itens.map((row) => row.id).join(",")})`,
  );

  const unidades = await prisma.unidade.findMany({
    where: { id: { in: [...new Set(itens.map((item) => item.unidade_id))] } },
    select: { id: true, condominio_id: true },
  });
  const condominioPorUnidade = new Map(unidades.map((row) => [row.id, row.condominio_id]));

  const configRascunho = await carregarConfigDisparoWhatsappDoPostgres();
  const nomeColaborador = await primeiroNomeColaboradorDisparo(usuario_id);
  const agora = new Date();
  const porId = new Map<string, { externalId: string; ok: boolean; error?: string }>();

  const grupos = new Map<string, typeof itens>();
  for (const item of itens) {
    const condominioId = condominioPorUnidade.get(item.unidade_id);
    const chave = chaveConexaoDisparoParaCondominio(configRascunho, condominioId ?? null);
    const lista = grupos.get(chave) ?? [];
    lista.push(item);
    grupos.set(chave, lista);
  }

  const chavesPacote = [...grupos.keys()].map((chave) =>
    chave === CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP
      ? chave
      : chaveConexaoConfigDisparoWhatsapp(chave),
  );
  const config = await validarConfigParaEnvioDisparoWhatsapp({ chavesConexao: chavesPacote });

  for (const [chave, grupo] of grupos) {
    const connectionId = connectionIdApiDisparoWhatsapp(chave);
    const mensagemConexao = obterMensagemDisparoParaConexao(
      config,
      connectionId,
      PROCESSO_DISPARO_USADO_NA_FILA,
    );
    const templateName = mensagemConexao.templateName.trim();
    const languageCode = obterLanguageCodeDisparoParaConexao(config, connectionId);
    const variaveisOrdem = obterVariaveisOrdemDisparoParaConexao(config, connectionId);

    const payload = grupo.map((item) => {
      const vars =
        item.variaveis_template && typeof item.variaveis_template === "object"
          ? (item.variaveis_template as Record<string, string>)
          : {};
      const unidadeTemplate = identificacaoUnidadeDisparoWhatsapp(
        item.rotulo_unidade ?? vars.unidade ?? "",
      );
      const varsEnvio = {
        ...vars,
        saudacao: saudacaoHorarioDisparoWhatsapp(),
        nome_negociador: nomeColaborador,
        ...(unidadeTemplate !== "—" ? { unidade: unidadeTemplate } : {}),
      };
      return {
        externalId: String(item.id),
        phone: item.telefone,
        templateName,
        languageCode,
        components: montarComponentsMeta(variaveisOrdem, varsEnvio),
      };
    });

    try {
      logFluxoEnvioDisparoWhatsapp(
        "info",
        `Chamada assistente lote ${loteId}: ${grupo.length} item(ns), timeout esperado ~${Math.round(timeoutEnvioMensagensAssistenteMs(grupo.length) / 1000)}s`,
      );
      const resposta = await enviarMensagensIntegracaoWhatsapp(
        payload,
        connectionId ? { connectionId } : undefined,
      );
      for (const row of resposta.results ?? []) {
        const normalizado = normalizarResultadoEnvioAssistenteDisparoWhatsapp(row);
        if (normalizado) porId.set(normalizado.externalId, normalizado);
      }
    } catch (error) {
      const message = normalizarErroChamadaAssistenteWhatsapp(error);
      logFluxoEnvioDisparoWhatsapp(
        "erro",
        `Assistente WhatsApp falhou no lote ${loteId} (conexão ${chave}, ${grupo.length} item(ns))`,
        message,
      );
      for (const item of grupo) {
        porId.set(String(item.id), {
          externalId: String(item.id),
          ok: false,
          error: message,
        });
      }
    }
  }

  for (const item of itens) {
    const resultado = porId.get(String(item.id));
    const ok = resultado?.ok === true;
    const erroEnvio = ok ? null : resultado?.error ?? "send_failed";
    await prisma.whatsapp_disparo_item.update({
      where: { id: item.id },
      data: {
        situacao: ok ? "enviado" : "falha",
        erro: erroEnvio,
        enviado_em: agora,
        payload_resposta: resultado ? (resultado as Prisma.InputJsonValue) : undefined,
      },
    });
    await registrarHistoricoEnvioDisparoWhatsapp(item, ok ? "enviado" : "falha", erroEnvio, agora);
    if (ok) {
      await registrarPalitagemEnvioDisparoWhatsapp(usuario_id, item, "automatico", undefined, agora);
    }
  }

  const restantes = await prisma.whatsapp_disparo_item.count({
    where: { lote_id: loteId, incluido: true, situacao: "pendente_revisao", ...filtroCondominio },
  });
  const emAndamento = restantes > 0;
  await finalizarSituacaoLoteDisparoWhatsapp(loteId);

  const resultados = [...porId.values()];
  const enviados = resultados.filter((row) => row.ok).length;
  const falhas = resultados.length - enviados;
  return { enviados, falhas, restantes, emAndamento };
}

export async function executarPacotesDisparoWhatsappPendentes() {
  const lotes = await prisma.whatsapp_disparo_lote.findMany({
    where: { situacao: "enviando" },
    orderBy: { aprovado_em: "asc" },
  });

  for (const lote of lotes) {
    if (!lote.aprovado_por_usuario_id) continue;

    const ultimoEnvio = await prisma.whatsapp_disparo_item.aggregate({
      where: { lote_id: lote.id, enviado_em: { not: null } },
      _max: { enviado_em: true },
    });
    const ultimo = ultimoEnvio._max.enviado_em;
    if (ultimo && Date.now() - ultimo.getTime() < INTERVALO_PACOTES_ENVIO_DISPARO_WHATSAPP_MS) {
      continue;
    }

    try {
      await executarEnvioPacoteDisparoWhatsapp(lote.id, lote.aprovado_por_usuario_id, {
        origem: "manutencao-pacotes",
      });
    } catch {
      /* erro já registrado em executarEnvioPacoteDisparoWhatsapp */
    }
  }
}

export async function aprovarEnvioDisparoWhatsapp(
  usuario_id: number,
  meta?: { ip?: string; userAgent?: string },
  opcoes?: { condominioId?: number },
) {
  await recuperarLotesDisparoWhatsappTravados();

  if (opcoes?.condominioId == null || !Number.isFinite(opcoes.condominioId)) {
    throw new IntegracaoWhatsappServiceError("Informe o condomínio do disparo.", 400);
  }

  const envioEmAndamento = await prisma.whatsapp_disparo_lote.findFirst({
    where: { situacao: "enviando" },
    select: { id: true },
  });
  if (envioEmAndamento) {
    throw new IntegracaoWhatsappServiceError(
      "Já há um envio em andamento. Aguarde até concluir os destinos pendentes do condomínio em curso.",
      409,
    );
  }

  const filtroCondominio = await filtroItensDisparoPorCondominio(opcoes.condominioId);
  const lote = await prisma.whatsapp_disparo_lote.findFirst({
    where: { situacao: "em_revisao" },
    orderBy: { gerado_em: "desc" },
    include: {
      itens: {
        where: { incluido: true, situacao: "pendente_revisao", ...filtroCondominio },
        select: { id: true, unidade_id: true },
      },
    },
  });
  if (!lote || lote.itens.length === 0) {
    throw new IntegracaoWhatsappServiceError(
      "Nenhum destino selecionado neste condomínio para envio.",
      400,
    );
  }

  const configEnvio = await carregarConfigDisparoWhatsappDoPostgres();
  const unidadesEnvio = await prisma.unidade.findMany({
    where: { id: { in: [...new Set(lote.itens.map((item) => item.unidade_id))] } },
    select: { id: true, condominio_id: true },
  });
  const condominioPorUnidadeEnvio = new Map(unidadesEnvio.map((row) => [row.id, row.condominio_id]));
  const chavesEnvio = new Set<string>();
  for (const item of lote.itens) {
    const condominioId = condominioPorUnidadeEnvio.get(item.unidade_id);
    chavesEnvio.add(chaveConexaoDisparoParaCondominio(configEnvio, condominioId ?? null));
  }
  await validarConfigParaEnvioDisparoWhatsapp({ chavesConexao: [...chavesEnvio] });

  const aprovadoEm = new Date();
  await prisma.whatsapp_disparo_lote.update({
    where: { id: lote.id },
    data: {
      situacao: "enviando",
      aprovado_por_usuario_id: usuario_id,
      aprovado_em: aprovadoEm,
      condominio_escopo_id: opcoes.condominioId,
    },
  });

  const filaEnvio = await prisma.whatsapp_disparo_item.findMany({
    where: { lote_id: lote.id, incluido: true, situacao: "pendente_revisao", ...filtroCondominio },
    orderBy: { id: "asc" },
  });
  for (const item of filaEnvio) {
    await registrarHistoricoEnvioDisparoWhatsapp(item, "enfileirado", null, aprovadoEm);
  }

  await writeAuditLog({
    entity: "whatsapp_disparo_lote",
    recordId: String(lote.id),
    action: "UPDATE",
    previousData: JSON.stringify({ situacao: "em_revisao" }),
    newData: JSON.stringify({ situacao: "enviando", destinos: filaEnvio.length }),
    changedFields: "situacao,aprovacao_envio",
    userId: usuario_id,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  logFluxoEnvioDisparoWhatsapp(
    "info",
    `Aprovação registrada — lote ${lote.id}, ${filaEnvio.length} destino(s); pacote enfileirado em segundo plano`,
  );

  void executarEnvioPacoteDisparoWhatsapp(lote.id, usuario_id, { origem: "aprovar" }).catch(() => {
    /* falha já logada e lote revertido em executarEnvioPacoteDisparoWhatsapp */
  });

  return {
    loteId: lote.id,
    iniciado: true,
    destinos: filaEnvio.length,
    enviados: 0,
    falhas: 0,
    restantes: filaEnvio.length,
    emAndamento: true,
  };
}