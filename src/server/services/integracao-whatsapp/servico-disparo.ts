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
  PROCESSO_DISPARO_COBRANCA_PRAZO,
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
  nomeTemplateDisparoCobrancaPrazo,
  prepararCorpoMetaDisparo,
  saudacaoHorarioDisparoWhatsapp,
  statusTemplateMetaWhatsappAprovado,
  statusTemplateMetaWhatsappVinculavelDisparo,
} from "@/shared/constants/disparo-whatsapp-mensagem";
import { digitosTelefone } from "@/lib/telefone";

export type LoteDisparoStatus = "em_revisao" | "enviando" | "concluido" | "cancelado";
export type ItemDisparoStatus = "pendente_revisao" | "enviado" | "falha" | "excluido";

/** Máximo de mensagens por chamada ao assistente; o restante segue em pacotes ao atualizar o painel. */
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
  },
) {
  const telefoneItem = digitosTelefone(row.telefone);
  const telefoneContato = digitosTelefone(extras?.telefone ?? "");
  const telefone = telefoneItem.length >= 10 ? telefoneItem : telefoneContato;
  return {
    id: row.id,
    lote_id: row.lote_id,
    unidadeId: row.unidade_id,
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
    const patch = patchSincronizacaoMetaProcesso(
      processoId,
      mensagemProc,
      templates,
      atual.variaveisOrdem,
    );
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
  try {
    await executarPacotesDisparoWhatsappPendentes();
  } catch (error) {
    console.warn(
      "[whatsapp-disparo] Falha ao continuar pacotes de envio:",
      error instanceof Error ? error.message : error,
    );
  }
  const lote = await prisma.whatsapp_disparo_lote.findFirst({
    where: { situacao: { in: ["em_revisao", "enviando"] } },
    orderBy: { gerado_em: "desc" },
    include: { itens: { orderBy: { dias_atraso: "desc" } } },
  });

  const dadosPorUnidade: Map<number, DadosResponsaveisUnidadeDisparo> = lote
    ? await dadosResponsaveisPorUnidades(lote.itens.map((item) => item.unidade_id))
    : new Map();

  return {
    config,
    integracaoConfigurada: integracaoWhatsappConfigurada(),
    lote: lote
      ? {
          id: lote.id,
          status: lote.situacao,
          geradoEm: lote.gerado_em.toISOString(),
          itens: lote.itens.map((item) => {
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
            });
          }),
        }
      : null,
  };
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

  const enviados = await prisma.whatsapp_disparo_item.findMany({
    where: { situacao: "enviado", chave_idempotencia: { in: [...chavesElegiveis] } },
    select: { chave_idempotencia: true },
  });
  const jaEnviados = new Set(enviados.map((row) => row.chave_idempotencia));

  const lote = await obterOuCriarLoteEmRevisao();
  let atualizados = 0;

  for (const candidato of candidatos) {
    if (jaEnviados.has(candidato.idempotencyKey)) continue;

    const telefoneIncluivel = candidato.telefone.length >= 10;

    const existente = await prisma.whatsapp_disparo_item.findUnique({
      where: { chave_idempotencia: candidato.idempotencyKey },
    });

    if (existente) {
      if (existente.situacao === "enviado") continue;
      const reentrada = existente.situacao === "excluido" || existente.situacao === "falha";
      // Em revisão, preserva WhatsApp já editado na fila; só completa se estiver vazio.
      const telefoneItem = digitosTelefone(existente.telefone);
      const telefone =
        reentrada || telefoneItem.length < 10 ? candidato.telefone : telefoneItem;
      const temTelefone = telefone.length >= 10;
      // Por padrão inclui quem tem WhatsApp. Se o telefone acabou de ficar disponível,
      // marca como incluído (não preserva o false legado de quando ainda não havia número).
      const telefoneRecemDisponivel = telefoneItem.length < 10 && temTelefone;
      const incluido =
        temTelefone && (reentrada || telefoneRecemDisponivel || existente.incluido);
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

    await prisma.whatsapp_disparo_item.create({
      data: {
        lote_id: lote.id,
        unidade_id: candidato.unidadeId,
        debito_id: candidato.debitoId,
        telefone: candidato.telefone,
        incluido: telefoneIncluivel,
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

  const itensLote = await prisma.whatsapp_disparo_item.findMany({
    where: { lote_id: lote.id, situacao: "pendente_revisao" },
    select: { id: true, chave_idempotencia: true },
  });
  for (const item of itensLote) {
    if (!chavesElegiveis.has(item.chave_idempotencia)) {
      await prisma.whatsapp_disparo_item.update({
        where: { id: item.id },
        data: { situacao: "excluido", incluido: false },
      });
    }
  }

  return { atualizados, loteId: lote.id };
}

function normalizarTextoTemplate(texto: string) {
  return texto.replace(/\s+/g, " ").trim();
}

async function resolverTemplateMetaPeloTexto(mensagem: string, processoId: string) {
  const alvo = normalizarTextoTemplate(mensagem);
  if (!alvo) return null;
  const templates = await listarTemplatesIntegracaoWhatsapp();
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
};

export async function atualizarConfigDisparoWhatsapp(patch: AtualizarConfigDisparoWhatsappPatch) {
  let atual = await carregarConfigDisparoWhatsappDoPostgres();
  const processoId =
    patch.processoEdicaoMensagem?.trim() ||
    (typeof patch.processoMensagemAtivo === "string" ? patch.processoMensagemAtivo.trim() : "") ||
    PROCESSO_DISPARO_USADO_NA_FILA;
  const mensagemAtual = obterMensagemProcessoDisparo(atual, processoId);
  let condominiosAlterados = false;

  if (
    patch.templateName !== undefined &&
    processoId === PROCESSO_DISPARO_COBRANCA_PRAZO &&
    integracaoWhatsappConfigurada()
  ) {
    const nome = patch.templateName.trim();
    if (!nome) {
      atual = definirMensagemProcessoDisparo(atual, processoId, {
        mensagem: "",
        templateName: "",
        mensagemStatus: "rascunho",
      });
    } else {
      let templates: Awaited<ReturnType<typeof listarTemplatesIntegracaoWhatsapp>>;
      try {
        templates = await listarTemplatesIntegracaoWhatsapp();
      } catch (error) {
        throw new IntegracaoWhatsappServiceError(
          error instanceof Error ? error.message : "Não foi possível listar templates na Meta.",
          502,
        );
      }
      const template = templates.find((item) => item.name === nome);
      if (!template || !nomeTemplateDisparoCobrancaPrazo(template.name)) {
        throw new IntegracaoWhatsappServiceError(
          "Template não encontrado ou fora do prefixo cobranca_prazo.",
          400,
        );
      }
      if (!statusTemplateMetaWhatsappVinculavelDisparo(template.status)) {
        throw new IntegracaoWhatsappServiceError(
          "Este template não pode ser vinculado (recusado, pausado ou indisponível na Meta).",
          400,
        );
      }
      atual = definirMensagemProcessoDisparo(atual, processoId, {
        mensagem: corpoMetaParaMensagemDisparo(template.body, atual.variaveisOrdem),
        templateName: template.name,
        mensagemStatus: "aprovada",
      });
      if (template.language.trim()) {
        atual = { ...atual, languageCode: template.language.trim() };
      }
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
      const template = await resolverTemplateMetaPeloTexto(corpoMeta, processoId);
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
  updates: Array<{
    id: number;
    incluido?: boolean;
    telefone?: string;
    email?: string;
    responsavelId?: number;
  }>,
) {
  const lote = await prisma.whatsapp_disparo_lote.findFirst({
    where: { situacao: "em_revisao" },
    orderBy: { gerado_em: "desc" },
  });
  if (!lote) throw new IntegracaoWhatsappServiceError("Não há lote em revisão.", 404);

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
      const responsavelIdEmail =
        responsavelIdAlvo ??
        dados?.vinculos.find(
          (item) =>
            item.nome.trim().toLocaleLowerCase("pt-BR") ===
            (atual.nome_titular ?? "").trim().toLocaleLowerCase("pt-BR"),
        )?.responsavelId ??
        dados?.contato?.responsavelId;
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
    }
  }

  return obterPainelDisparoWhatsapp();
}

export async function cancelarLoteDisparoWhatsapp() {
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
  return lote.id;
}

async function primeiroNomeColaboradorDisparo(usuario_id: number) {
  const row = await prisma.usuario.findUnique({ where: { id: usuario_id }, select: { nome: true } });
  const completo = row?.nome?.trim() ?? "";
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

async function enviarPacoteDisparoWhatsapp(loteId: number, usuario_id: number) {
  const config = await validarConfigParaEnvioDisparoWhatsapp();
  const itens = await prisma.whatsapp_disparo_item.findMany({
    where: { lote_id: loteId, incluido: true, situacao: "pendente_revisao" },
    orderBy: { id: "asc" },
    take: TAMANHO_PACOTE_ENVIO_DISPARO_WHATSAPP,
  });

  if (itens.length === 0) {
    await prisma.whatsapp_disparo_lote.update({
      where: { id: loteId },
      data: { situacao: "concluido" },
    });
    return { enviados: 0, falhas: 0, restantes: 0, emAndamento: false };
  }

  const unidades = await prisma.unidade.findMany({
    where: { id: { in: [...new Set(itens.map((item) => item.unidade_id))] } },
    select: { id: true, condominio_id: true },
  });
  const condominioPorUnidade = new Map(unidades.map((row) => [row.id, row.condominio_id]));

  const nomeColaborador = await primeiroNomeColaboradorDisparo(usuario_id);
  const agora = new Date();
  const porId = new Map<string, { externalId: string; ok: boolean; error?: string }>();

  const grupos = new Map<string, typeof itens>();
  for (const item of itens) {
    const condominioId = condominioPorUnidade.get(item.unidade_id);
    const connectionId =
      (condominioId != null ? config.conexoesPorCondominio[String(condominioId)]?.trim() : "") ||
      "";
    const chave = connectionId || "__default__";
    const lista = grupos.get(chave) ?? [];
    lista.push(item);
    grupos.set(chave, lista);
  }

  for (const [chave, grupo] of grupos) {
    const connectionId = chave === "__default__" ? undefined : chave;
    if (!connectionId) {
      for (const item of grupo) {
        porId.set(String(item.id), {
          externalId: String(item.id),
          ok: false,
          error: "missing_connection",
        });
      }
      continue;
    }

    const payload = grupo.map((item) => {
      const vars =
        item.variaveis_template && typeof item.variaveis_template === "object"
          ? (item.variaveis_template as Record<string, string>)
          : {};
      const varsEnvio = {
        ...vars,
        saudacao: saudacaoHorarioDisparoWhatsapp(),
        nome_atendente: nomeColaborador,
      };
      return {
        externalId: String(item.id),
        phone: item.telefone,
        templateName: config.templateName,
        languageCode: config.languageCode,
        components: montarComponentsMeta(config.variaveisOrdem, varsEnvio),
      };
    });

    try {
      const resposta = await enviarMensagensIntegracaoWhatsapp(payload, { connectionId });
      for (const row of resposta.results ?? []) {
        porId.set(row.externalId, row);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "send_failed";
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
    await prisma.whatsapp_disparo_item.update({
      where: { id: item.id },
      data: {
        situacao: ok ? "enviado" : "falha",
        erro: ok ? null : resultado?.error ?? "send_failed",
        enviado_em: ok ? agora : null,
        payload_resposta: resultado ? (resultado as Prisma.InputJsonValue) : undefined,
      },
    });
  }

  const restantes = await prisma.whatsapp_disparo_item.count({
    where: { lote_id: loteId, incluido: true, situacao: "pendente_revisao" },
  });
  const emAndamento = restantes > 0;
  if (!emAndamento) {
    await prisma.whatsapp_disparo_lote.update({
      where: { id: loteId },
      data: { situacao: "concluido" },
    });
  }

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
      await enviarPacoteDisparoWhatsapp(lote.id, lote.aprovado_por_usuario_id);
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : String(error);
      console.error(`[whatsapp-disparo] pacote do lote ${lote.id} falhou:`, mensagem);
    }
  }
}

export async function aprovarEnvioDisparoWhatsapp(usuario_id: number) {
  await validarConfigParaEnvioDisparoWhatsapp();

  const envioEmAndamento = await prisma.whatsapp_disparo_lote.findFirst({
    where: { situacao: "enviando" },
    select: { id: true },
  });
  if (envioEmAndamento) {
    throw new IntegracaoWhatsappServiceError(
      "Já há um envio em andamento. Aguarde até concluir os destinos pendentes.",
      409,
    );
  }

  const lote = await prisma.whatsapp_disparo_lote.findFirst({
    where: { situacao: "em_revisao" },
    orderBy: { gerado_em: "desc" },
    include: {
      itens: {
        where: { incluido: true, situacao: "pendente_revisao" },
        select: { id: true },
      },
    },
  });
  if (!lote || lote.itens.length === 0) {
    throw new IntegracaoWhatsappServiceError("Nenhum destino selecionado para envio.", 400);
  }

  await prisma.whatsapp_disparo_lote.update({
    where: { id: lote.id },
    data: { situacao: "enviando", aprovado_por_usuario_id: usuario_id, aprovado_em: new Date() },
  });

  try {
    const resultado = await enviarPacoteDisparoWhatsapp(lote.id, usuario_id);
    return { loteId: lote.id, ...resultado };
  } catch (error) {
    await prisma.whatsapp_disparo_lote.update({
      where: { id: lote.id },
      data: { situacao: "em_revisao", aprovado_por_usuario_id: null, aprovado_em: null },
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