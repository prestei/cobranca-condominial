import { agoraIso, escopoCondominios, escopoUnidades, situacaoRetorno, type Atendimento, type AtribuicaoCobranca, type Cadastros, type NotificacaoFalha, type NotificacaoInterna } from "@/data/catalogo";
import { loadCadastrosForScope, loadFullOperationalCadastros } from "@/lib/db/cadastros-scope";
import { findCondominiumById } from "@/lib/db/repositories/condominium-repository";
import {
  createInternalNotification,
  findInternalNotificationById,
  findInternalNotificationByIdempotencyKey,
  listInternalNotificationsByRecipient,
  nextNotificationFailureId,
  prependNotificationFailure,
  updateInternalNotification,
} from "@/lib/db/repositories/notification-repository";
import { findUnitById } from "@/lib/db/repositories/unit-repository";
import { openAssignmentForUnit } from "@/lib/db/service-context";
import { temPermissao } from "@/lib/permissions/check";
import { permissoesDoUsuarioId } from "@/lib/permissions/access";
import { dataHoraPartesEmFuso, hojeEmFuso, minutosDesdeMeiaNoite, FUSO_NOTIFICACOES } from "@/lib/notificacoes/helpers";
import { processarAlertasPrazoInadimplencia } from "@/lib/notificacoes/alertas-prazo-inadimplencia-service";
import { destinatarioPodeReceberNotificacaoOperacional } from "@/lib/notificacoes/helpers";
import { dispatchPushForInternalNotification } from "@/lib/notificacoes/push-dispatch";
import { resolverUrlRegistroNotificacao } from "@/lib/notificacoes/helpers";
import { formatRelativeNotificationTime } from "@/lib/notificacoes/relative-time";
import { agruparNotificacoesEtapasAcordo } from "@/lib/notificacoes/agrupar-notificacoes-acordo";
import { listNegotiationProposalsByIds } from "@/lib/db/repositories/negotiation-repository";
import {
  montarDescricaoCobrancaAtribuida,
  montarDescricaoCobrancaAtribuidaLote,
  montarDescricaoNotificacaoRetorno,
  tituloCobrancaAtribuida,
  tituloNotificacaoRetornoAgendado,
  tituloNotificacaoRetornoLembreteHoje,
} from "@/lib/notificacoes/reminder-descriptions";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export class NotificacaoServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Canais externos desativados até aprovação de provedor (T34). */
export const CANAIS_EXTERNOS_HABILITADOS = {
  whatsapp: false,
  sms: false,
  email: false,
  push: false,
} as const;

export type EventoNotificacaoInterna = NotificacaoInterna["evento"];

export type PreferenciasNotificacaoUsuario = {
  lembreteRetornoHoje: boolean;
  /** HH:mm no fuso America/Bahia */
  horarioLembrete: string;
};

const preferenciasPorUsuario = new Map<number, PreferenciasNotificacaoUsuario>();

const preferenciasPadrao: PreferenciasNotificacaoUsuario = {
  lembreteRetornoHoje: true,
  horarioLembrete: "08:00",
};

export function obterPreferenciasNotificacao(userId: number): PreferenciasNotificacaoUsuario {
  return { ...(preferenciasPorUsuario.get(userId) ?? preferenciasPadrao) };
}

export function atualizarPreferenciasNotificacao(
  userId: number,
  patch: Partial<PreferenciasNotificacaoUsuario>,
): PreferenciasNotificacaoUsuario {
  const atual = obterPreferenciasNotificacao(userId);
  const next = { ...atual, ...patch };
  preferenciasPorUsuario.set(userId, next);
  return next;
}

async function assertPodeConsultarNotificacoes(userId: number) {
  const cadastros = await loadCadastrosForScope();
  const perm = permissoesDoUsuarioId(userId, cadastros);
  if (!temPermissao(perm, "dashboard", "ler")) {
    throw new NotificacaoServiceError("Sem permissão para consultar notificações.", 403);
  }
}

async function destinatarioPodeReceber(userId: number) {
  return destinatarioPodeReceberNotificacaoOperacional(userId);
}

async function destinatarioRetornoAgendado(atendimento: Atendimento): Promise<number | null> {
  const unidadeId = Number(atendimento.unidadeId);
  const vigente = await openAssignmentForUnit(unidadeId);
  if (vigente?.atendenteId) return vigente.atendenteId;
  return atendimento.usuarioId;
}

async function registrarFalha(entry: Omit<NotificacaoFalha, "id" | "ocorridoEm">) {
  const registro: NotificacaoFalha = {
    id: await nextNotificationFailureId(),
    ocorridoEm: agoraIso(),
    ...entry,
  };
  await prependNotificationFailure(registro);
}

async function rotulosUnidade(unidadeId: number) {
  const unidade = await findUnitById(unidadeId);
  if (!unidade) {
    return { condominioNome: "—", unidadeIdentificacao: "—" };
  }
  const condominio = await findCondominiumById(unidade.condominioId);
  return {
    condominioNome: condominio?.nome ?? "—",
    unidadeIdentificacao: unidade.identificacao,
  };
}

async function criarNotificacao(
  input: Omit<NotificacaoInterna, "id" | "criadoEm" | "lidaEm">,
  opcoes?: { elegivel?: (userId: number) => Promise<boolean> },
): Promise<NotificacaoInterna | null> {
  const podeReceber = opcoes?.elegivel ?? destinatarioPodeReceber;
  if (!(await podeReceber(input.destinatarioId))) {
    return null;
  }

  const existente = await findInternalNotificationByIdempotencyKey(input.chaveIdempotencia);
  if (existente) return existente;

  try {
    const salvo = await createInternalNotification({
      criadoEm: agoraIso(),
      lidaEm: null,
      ...input,
    });
    void dispatchPushForInternalNotification(salvo);
    return salvo;
  } catch (error) {
    await registrarFalha({
      chaveIdempotencia: input.chaveIdempotencia,
      evento: input.evento,
      destinatarioId: input.destinatarioId,
      erro: error instanceof Error ? error.message : "Erro desconhecido ao gravar notificação.",
    });
    return null;
  }
}

export async function emitirNotificacaoRetornoAgendado(atendimento: Atendimento): Promise<NotificacaoInterna | null> {
  if (!atendimento.dataProximaAcao.trim() || atendimento.retornoConcluidoEm?.trim()) return null;
  const destinatarioId = await destinatarioRetornoAgendado(atendimento);
  if (!destinatarioId) return null;

  const unidadeId = Number(atendimento.unidadeId);
  const dataRef = atendimento.dataProximaAcao.slice(0, 10);
  const chaveIdempotencia = `retorno_agendado:${atendimento.id}:${destinatarioId}:${dataRef}`;
  const unidade = await findUnitById(unidadeId);
  const rotulos = await rotulosUnidade(unidadeId);

  return criarNotificacao({
    chaveIdempotencia,
    evento: "retorno_agendado",
    destinatarioId,
    titulo: tituloNotificacaoRetornoAgendado(rotulos),
    descricao: montarDescricaoNotificacaoRetorno(rotulos, atendimento),
    entidadeTipo: "service_ticket",
    registroId: atendimento.id,
    unidadeId,
    condominioId: unidade?.condominioId ?? null,
  });
}

function cobrancaAtribuidaEmLote(item: Pick<NotificacaoInterna, "evento" | "registroId">): boolean {
  return item.evento === "cobranca_atribuida" && item.registroId.startsWith("lote:");
}

export async function emitirNotificacaoCobrancaAtribuida(atribuicao: AtribuicaoCobranca): Promise<NotificacaoInterna | null> {
  const destinatarioId = atribuicao.atendenteId;
  const chaveIdempotencia = `cobranca_atribuida:${atribuicao.id}:${destinatarioId}`;
  const unidade = await findUnitById(atribuicao.unidadeId);
  const rotulos = await rotulosUnidade(atribuicao.unidadeId);

  return criarNotificacao({
    chaveIdempotencia,
    evento: "cobranca_atribuida",
    destinatarioId,
    titulo: tituloCobrancaAtribuida(rotulos.unidadeIdentificacao),
    descricao: montarDescricaoCobrancaAtribuida(rotulos, atribuicao.motivo),
    entidadeTipo: "collection_assignment",
    registroId: String(atribuicao.id),
    unidadeId: atribuicao.unidadeId,
    condominioId: unidade?.condominioId ?? null,
  });
}

/** Uma notificação por atendente; várias unidades no mesmo lote viram um único alerta. */
export async function emitirNotificacoesCobrancaAtribuida(atribuicoes: AtribuicaoCobranca[]): Promise<void> {
  if (atribuicoes.length === 0) return;

  const porAtendente = new Map<number, AtribuicaoCobranca[]>();
  for (const atribuicao of atribuicoes) {
    const grupo = porAtendente.get(atribuicao.atendenteId) ?? [];
    grupo.push(atribuicao);
    porAtendente.set(atribuicao.atendenteId, grupo);
  }

  for (const [destinatarioId, grupo] of porAtendente) {
    if (grupo.length === 1) {
      await emitirNotificacaoCobrancaAtribuida(grupo[0]!);
      continue;
    }

    const idsOrdenados = grupo.map((item) => item.id).sort((a, b) => a - b);
    const chaveIdempotencia = `cobranca_atribuida:lote:${destinatarioId}:${idsOrdenados.join(",")}`;
    const motivo = grupo[0]?.motivo?.trim();
    const qtd = grupo.length;
    const titulo = `${qtd} cobranças atribuídas à sua carteira`;
    const descricao = montarDescricaoCobrancaAtribuidaLote(qtd, motivo);

    await criarNotificacao({
      chaveIdempotencia,
      evento: "cobranca_atribuida",
      destinatarioId,
      titulo,
      descricao,
      entidadeTipo: "collection_assignment",
      registroId: `lote:${idsOrdenados.join("-")}`,
      unidadeId: 0,
      condominioId: null,
    });
  }
}

/** Reprocessa lembrete diário de retornos para hoje (idempotente por dia). */
export async function processarLembretesRetornoHoje(referenciaIso = agoraIso()) {
  const hoje = hojeEmFuso();
  const cadastros = await loadFullOperationalCadastros();

  for (const atendimento of cadastros.atendimentos) {
    if (!atendimento.dataProximaAcao.trim() || atendimento.retornoConcluidoEm?.trim()) continue;
    if (situacaoRetorno(atendimento.dataProximaAcao, hoje) !== "hoje") continue;

    const destinatarioId = await destinatarioRetornoAgendado(atendimento);
    if (!destinatarioId) continue;

    const prefs = obterPreferenciasNotificacao(destinatarioId);
    if (!prefs.lembreteRetornoHoje) continue;

    const partes = dataHoraPartesEmFuso(referenciaIso);
    if (!partes) continue;
    const limite = minutosDesdeMeiaNoite(prefs.horarioLembrete);
    if (minutosDesdeMeiaNoite(partes.hora) < limite) continue;

    const unidadeId = Number(atendimento.unidadeId);
    const unidade = cadastros.unidades.find((u) => u.id === unidadeId);
    const rotulos = await rotulosUnidade(unidadeId);
    const chaveIdempotencia = `retorno_lembrete_hoje:${atendimento.id}:${destinatarioId}:${hoje}`;

    await criarNotificacao({
      chaveIdempotencia,
      evento: "retorno_lembrete_hoje",
      destinatarioId,
      titulo: tituloNotificacaoRetornoLembreteHoje(rotulos),
      descricao: montarDescricaoNotificacaoRetorno(rotulos, atendimento, { lembreteHoje: true }),
      entidadeTipo: "service_ticket",
      registroId: atendimento.id,
      unidadeId,
      condominioId: unidade?.condominioId ?? null,
    });
  }
}

export type NotificacaoApresentacao = NotificacaoInterna & {
  urlRegistro: string | null;
  relativo: string;
};

export { resolverUrlRegistroNotificacao };

async function usuarioAcessaRegistro(userId: number, item: NotificacaoInterna, cadastros: Cadastros): Promise<boolean> {
  /** Caixa pessoal: quem recebeu o alerta pode abrir o deep link do lembrete. */
  if (item.destinatarioId === userId) {
    return true;
  }

  if (cobrancaAtribuidaEmLote(item)) {
    if (item.destinatarioId !== userId) return false;
    const permLote = permissoesDoUsuarioId(userId, cadastros);
    if (temPermissao(permLote, "usuarios", "criar")) return true;
    return temPermissao(permLote, "atendimentos", "ler");
  }

  const idsCondominio = new Set(escopoCondominios(cadastros, userId).map((c) => c.id));
  const unidade = item.unidadeId ? cadastros.unidades.find((u) => u.id === item.unidadeId) : undefined;
  if (!unidade || !idsCondominio.has(unidade.condominioId)) return false;

  const perm = permissoesDoUsuarioId(userId, cadastros);
  const veCarteiraGeral = temPermissao(perm, "usuarios", "criar");
  if (veCarteiraGeral) return true;

  const idsUnidade = new Set(escopoUnidades(cadastros, userId).map((u) => u.id));
  if (!idsUnidade.has(item.unidadeId)) return false;

  if (item.entidadeTipo === "service_ticket") {
    const atendimento = cadastros.atendimentos.find((a) => a.id === item.registroId);
    if (!atendimento) return false;
    const vigente = await openAssignmentForUnit(item.unidadeId);
    if (vigente && vigente.atendenteId === userId) return true;
    return atendimento.usuarioId === userId;
  }

  if (item.entidadeTipo === "collection_assignment") {
    const vigente = await openAssignmentForUnit(item.unidadeId);
    return vigente?.atendenteId === userId;
  }

  if (item.entidadeTipo === "debt") {
    const vigente = await openAssignmentForUnit(item.unidadeId);
    if (vigente?.atendenteId === userId) return true;
    return veCarteiraGeral;
  }

  if (item.entidadeTipo === "negotiation_proposal") {
    if (veCarteiraGeral) return true;
    if (temPermissao(perm, "negociacoes", "ler")) return true;
    const vigente = await openAssignmentForUnit(item.unidadeId);
    return vigente?.atendenteId === userId;
  }

  return false;
}

function montarApresentacao(item: NotificacaoInterna): NotificacaoApresentacao {
  return {
    ...item,
    urlRegistro: resolverUrlRegistroNotificacao(item),
    relativo: formatRelativeNotificationTime(item.criadoEm),
  };
}

const cacheNotificacoesAgrupadas = new Map<number, { at: number; data: NotificacaoInterna[] }>();
const notificacoesAgrupadasEmCarga = new Map<number, Promise<NotificacaoInterna[]>>();
const TTL_NOTIFICACOES_AGRUPADAS_MS = 6_000;

/** Evita reprocessar catálogo inteiro a cada poll do header (listagem + contagem em paralelo). */
const INTERVALO_EFEITOS_COLATERAIS_MS = 60_000;
let ultimoEfeitosColateraisEm = 0;
let efeitosColateraisEmAndamento: Promise<void> | null = null;

async function garantirEfeitosColateraisNotificacoes() {
  const agora = Date.now();
  if (agora - ultimoEfeitosColateraisEm < INTERVALO_EFEITOS_COLATERAIS_MS) {
    return;
  }
  if (efeitosColateraisEmAndamento) {
    return;
  }
  efeitosColateraisEmAndamento = (async () => {
    try {
      await processarLembretesRetornoHoje();
      await processarAlertasPrazoInadimplencia();
      try {
        const { processarAlertasEtapasAcordo } = await import("@/lib/notificacoes/agreement-pipeline-alerts");
        await processarAlertasEtapasAcordo();
      } catch (error) {
        registrarErroSistema("notificacoes/acordo", error);
      }
      ultimoEfeitosColateraisEm = Date.now();
    } finally {
      efeitosColateraisEmAndamento = null;
    }
  })();
  await efeitosColateraisEmAndamento;
}

async function montarNotificacoesVisiveisAgrupadas(userId: number): Promise<NotificacaoInterna[]> {
  const lista = await listInternalNotificationsByRecipient(userId);
  const propostaIds = [
    ...new Set(
      lista
        .filter(
          (item) =>
            item.entidadeTipo === "negotiation_proposal" &&
            (item.evento === "acordo_etapa_pendente" || item.evento === "acordo_etapa_lembrete"),
        )
        .map((item) => Number(item.registroId.trim()))
        .filter((id) => Number.isFinite(id) && id > 0),
    ),
  ];
  const propostas = await listNegotiationProposalsByIds(propostaIds);
  return agruparNotificacoesEtapasAcordo(lista, propostas);
}

async function notificacoesVisiveisAgrupadas(userId: number): Promise<NotificacaoInterna[]> {
  const agora = Date.now();
  const emCache = cacheNotificacoesAgrupadas.get(userId);
  if (emCache && agora - emCache.at < TTL_NOTIFICACOES_AGRUPADAS_MS) {
    return emCache.data;
  }
  const emAndamento = notificacoesAgrupadasEmCarga.get(userId);
  if (emAndamento) return emAndamento;

  const promessa = montarNotificacoesVisiveisAgrupadas(userId)
    .then((agrupada) => {
      cacheNotificacoesAgrupadas.set(userId, { at: Date.now(), data: agrupada });
      return agrupada;
    })
    .finally(() => {
      if (notificacoesAgrupadasEmCarga.get(userId) === promessa) {
        notificacoesAgrupadasEmCarga.delete(userId);
      }
    });
  notificacoesAgrupadasEmCarga.set(userId, promessa);
  return promessa;
}

export async function listarNotificacoes(
  userId: number,
  opcoes?: { limit?: number; apenasNaoLidas?: boolean },
): Promise<NotificacaoApresentacao[]> {
  await assertPodeConsultarNotificacoes(userId);
  void garantirEfeitosColateraisNotificacoes().catch((error) => {
    registrarErroSistema("notificacoes/efeitos-colaterais", error);
  });

  const limit = Math.min(100, Math.max(1, opcoes?.limit ?? 20));
  let lista = await notificacoesVisiveisAgrupadas(userId);
  if (opcoes?.apenasNaoLidas) {
    lista = lista.filter((item) => !item.lidaEm);
  }
  return lista
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
    .slice(0, limit)
    .map(montarApresentacao);
}

export async function contarNotificacoesNaoLidas(userId: number) {
  await assertPodeConsultarNotificacoes(userId);
  const lista = await notificacoesVisiveisAgrupadas(userId);
  return lista.filter((item) => !item.lidaEm).length;
}

export async function marcarNotificacaoLida(userId: number, id: number): Promise<NotificacaoApresentacao> {
  await assertPodeConsultarNotificacoes(userId);
  const alvo = await findInternalNotificationById(id);
  if (!alvo || alvo.destinatarioId !== userId) {
    throw new NotificacaoServiceError("Notificação não encontrada.", 404);
  }
  if (alvo.lidaEm) return montarApresentacao(alvo);

  const atualizado: NotificacaoInterna = { ...alvo, lidaEm: agoraIso() };
  const salvo = await updateInternalNotification(atualizado);
  return montarApresentacao(salvo);
}

export async function marcarTodasNotificacoesLidas(userId: number) {
  await assertPodeConsultarNotificacoes(userId);
  const agora = agoraIso();
  const lista = await listInternalNotificationsByRecipient(userId);
  for (const item of lista) {
    if (!item.lidaEm) {
      await updateInternalNotification({ ...item, lidaEm: agora });
    }
  }
  return contarNotificacoesNaoLidas(userId);
}

export async function obterNotificacaoParaAbrir(userId: number, id: number): Promise<NotificacaoApresentacao> {
  await assertPodeConsultarNotificacoes(userId);
  const alvo = await findInternalNotificationById(id);
  if (!alvo || alvo.destinatarioId !== userId) {
    throw new NotificacaoServiceError("Notificação não encontrada.", 404);
  }
  const cadastros = await loadFullOperationalCadastros();
  if (!(await usuarioAcessaRegistro(userId, alvo, cadastros))) {
    throw new NotificacaoServiceError("Registro relacionado fora do seu escopo.", 403);
  }
  return montarApresentacao(alvo);
}

/** Reprocessa evento (testes de idempotência). */
export async function reprocessarEventoRetornoAgendado(atendimentoId: string): Promise<NotificacaoInterna | null> {
  const cadastros = await loadFullOperationalCadastros();
  const atendimento = cadastros.atendimentos.find((item) => item.id === atendimentoId);
  if (!atendimento) return null;
  return emitirNotificacaoRetornoAgendado(atendimento);
}

export function fusoOperacionalNotificacoes() {
  return FUSO_NOTIFICACOES;
}
