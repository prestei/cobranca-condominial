import {
  debitoEmAberto,
  escopoCondominios,
  formatarData,
  formatarMoeda,
  persistedDebtBalanceAmount,
  type Atendimento,
  type AtribuicaoCobranca,
  type Cadastros,
  type Debito,
  type PagamentoAcordo,
  type EncaminhamentoJuridico,
  type PropostaNegociacao,
  type DecisaoProximoPassoNegociacao,
  type Unidade,
} from "@/data/catalogo";
import { getCadastros } from "@/data/catalogo-store";
import { loadCadastrosParaHistoricoUnidade } from "@/lib/db/cadastros-scope";
import { reconciliarPalitagemDisparoUnidade } from "@/lib/integracao-whatsapp/servico-disparo";
import { calcularResumoAcordo, type ResumoAcordo } from "@/lib/acordos/resumo";
import { codigoReDoUsuario } from "@/lib/colaboradores/re";
import { listDebtOperationalSituationChangesByDebtIds } from "@/lib/db/repositories/debt-operational-situation-repository";
import { listSettlementsByUnit } from "@/lib/db/repositories/debt-settlement-repository";
import { listNextStepDecisionsByUnit } from "@/lib/db/repositories/negotiation-next-step-repository";
import { rotuloAcaoProximoPassoNegociacao } from "@/lib/negociacoes/helpers";
import {
  atendenteAutorPropostaAceitaNaUnidade,
  atendenteAutorPropostaAceitaNaUnidadeDb,
} from "@/lib/negociacoes/escopo-atendente-autor";
import { agreementPipelineProgress } from "@/shared/lib/agreement-pipeline";
import { textoSemDebitosVinculados } from "@/shared/lib/debitos-vinculados-historico";
import { auditoriaAberturaFechamentoPeriodoInadimplencia } from "@/lib/auditoria/utils";
import { temPermissao } from "@/lib/permissions/check";
import { permissoesDoUsuarioId } from "@/lib/permissions/access";

export class HistoricoUnidadeServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type {
  EventoHistoricoUnidade,
  HistoricoUnidadeReferencia,
  HistoricoUnidadeResposta,
} from "@/shared/types/historico-unidade";
import type {
  EventoHistoricoUnidade,
  HistoricoUnidadeReferencia,
  HistoricoUnidadeResposta,
} from "@/shared/types/historico-unidade";

function usuarioVeCarteiraGeral(userId: number, cadastros: Cadastros) {
  const perm = permissoesDoUsuarioId(userId, cadastros);
  return temPermissao(perm, "usuarios", "criar");
}

function atribuicaoVigente(cadastros: Cadastros, unidadeId: number): AtribuicaoCobranca | undefined {
  return cadastros.atribuicoesCobranca.find((item) => item.unidadeId === unidadeId && !item.encerradoEm);
}

function idsCondominioNoEscopo(userId: number, cadastros: Cadastros): Set<number> {
  return new Set(escopoCondominios(cadastros, userId).map((item) => item.id));
}

export function podeConsultarHistoricoUnidade(userId: number, cadastros: Cadastros = getCadastros()) {
  const perm = permissoesDoUsuarioId(userId, cadastros);
  return temPermissao(perm, "unidades", "ler") || temPermissao(perm, "atendimentos", "ler");
}

async function assertAcessoHistorico(userId: number, unidade: Unidade, cadastros: Cadastros) {
  if (!podeConsultarHistoricoUnidade(userId, cadastros)) {
    throw new HistoricoUnidadeServiceError("Sem permissão para consultar o histórico da unidade.", 403);
  }
  const perm = permissoesDoUsuarioId(userId, cadastros);
  const autorAcordoAceito =
    atendenteAutorPropostaAceitaNaUnidade(cadastros, userId, unidade.id) ||
    (await atendenteAutorPropostaAceitaNaUnidadeDb(userId, unidade.id));
  const ids = idsCondominioNoEscopo(userId, cadastros);
  if (!ids.has(unidade.condominioId) && !autorAcordoAceito) {
    throw new HistoricoUnidadeServiceError("Unidade fora do seu escopo de acesso.", 403);
  }
  if (!temPermissao(perm, "unidades", "ler") && !usuarioVeCarteiraGeral(userId, cadastros)) {
    const vigente = atribuicaoVigente(cadastros, unidade.id);
    if (vigente && vigente.atendenteId !== userId && !autorAcordoAceito) {
      throw new HistoricoUnidadeServiceError(
        "Esta unidade não está na sua carteira. Consulte a administradora.",
        403,
      );
    }
  }
}

function rotuloAutor(
  userId: number,
  cadastros: Cadastros,
): { ator: string; atorPerfil: EventoHistoricoUnidade["atorPerfil"] } {
  const usuario = cadastros.usuarios.find((item) => item.id === userId);
  if (!usuario) {
    return { ator: "—", atorPerfil: "outro" };
  }
  const cargo = cadastros.cargos.find((item) => item.id === usuario.cargoId);
  const re = codigoReDoUsuario(usuario);
  if (re) {
    return { ator: re, atorPerfil: "atendente" };
  }
  if (cargo?.nome === "Advogado") {
    return { ator: usuario.nome.trim() || "Advogado", atorPerfil: "advogado" };
  }
  if (cargo?.nome === "Administrador") {
    return { ator: "Administradora", atorPerfil: "administradora" };
  }
  return { ator: usuario.nome.trim() || "Colaborador", atorPerfil: "outro" };
}

function rotuloDataProximaAcao(data: string) {
  const limpa = data.trim();
  if (!limpa) return "";
  return formatarData(limpa);
}

function resultadoTentativa(atendimento: Atendimento) {
  const partes = [atendimento.respondeu === "Sim" ? "Respondeu" : "Sem resposta"];
  if (atendimento.motivo.trim()) partes.push(atendimento.motivo);
  partes.push(atendimento.status);
  return partes.join(" · ");
}

/** Legado: atendimentos espelhados automaticamente pela proposta (fluxo removido). */
function atendimentoEspelhoPropostaLegado(descricao: string | undefined): boolean {
  return (descricao ?? "").includes("[[sync:proposta:");
}

function eventosDeTentativa(atendimento: Atendimento, cadastros: Cadastros): EventoHistoricoUnidade[] {
  if (atendimentoEspelhoPropostaLegado(atendimento.descricao)) {
    return [];
  }
  const { ator, atorPerfil } = rotuloAutor(atendimento.usuarioId, cadastros);
  const observacaoDescricao = textoSemDebitosVinculados(atendimento.descricao);
  const eventos: EventoHistoricoUnidade[] = [
    {
      id: `tentativa-${atendimento.id}`,
      tipo: "tentativa",
      origem: "service_ticket",
      dataHora: atendimento.dataHora,
      ator,
      atorPerfil,
      titulo: atendimento.assunto.trim() || "Tentativa de cobrança",
      meio: atendimento.canal,
      resultado: resultadoTentativa(atendimento),
      motivo: atendimento.motivo || undefined,
      observacao: observacaoDescricao || undefined,
      proximoPasso:
        atendimento.dataProximaAcao.trim() && atendimento.proximaAcao.trim()
          ? `${atendimento.proximaAcao} (${rotuloDataProximaAcao(atendimento.dataProximaAcao)})`
          : atendimento.dataProximaAcao.trim()
            ? rotuloDataProximaAcao(atendimento.dataProximaAcao)
            : atendimento.proximaAcao.trim() || undefined,
      registroOrigemId: atendimento.id,
    },
  ];

  if (atendimento.retornoConcluidoEm?.trim() && atendimento.retornoConcluidoPorId) {
    const conclusao = rotuloAutor(atendimento.retornoConcluidoPorId, cadastros);
    eventos.push({
      id: `retorno-${atendimento.id}`,
      tipo: "retorno_concluido",
      origem: "service_ticket",
      dataHora: atendimento.retornoConcluidoEm,
      ator: conclusao.ator,
      atorPerfil: conclusao.atorPerfil,
      titulo: "Retorno agendado realizado",
      observacao: atendimento.dataProximaAcao.trim()
        ? `Agendamento original: ${rotuloDataProximaAcao(atendimento.dataProximaAcao)}`
        : undefined,
      registroOrigemId: atendimento.id,
    });
  }

  return eventos;
}

function eventoRedistribuicao(registro: AtribuicaoCobranca, cadastros: Cadastros): EventoHistoricoUnidade {
  const reAtual = rotuloAutor(registro.atendenteId, cadastros);
  const reAnterior =
    registro.anteriorAtendenteId != null ? rotuloAutor(registro.anteriorAtendenteId, cadastros).ator : null;
  const { ator, atorPerfil } = rotuloAutor(registro.atribuidoPorId, cadastros);
  const titulo = registro.anteriorAtendenteId ? "Redistribuição de cobrança" : "Atribuição de cobrança";
  const observacao = [
    reAnterior ? `De ${reAnterior} para ${reAtual.ator}` : `Responsável: ${reAtual.ator}`,
    registro.motivo.trim() ? registro.motivo : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    id: `atribuicao-${registro.id}`,
    tipo: "redistribuicao",
    origem: "collection_assignment",
    dataHora: registro.atribuidoEm,
    ator,
    atorPerfil,
    titulo,
    observacao: observacao || undefined,
    registroOrigemId: String(registro.id),
  };
}

function eventoEncaminhamentoJuridico(
  encaminhamento: EncaminhamentoJuridico,
  cadastros: Cadastros,
): EventoHistoricoUnidade {
  const { ator, atorPerfil } = rotuloAutor(encaminhamento.usuarioId, cadastros);
  const observacao = [
    encaminhamento.resumoContexto.trim(),
    encaminhamento.observacoes.trim(),
    `Advogado: ${encaminhamento.advogadoResponsavel}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    id: `juridico-${encaminhamento.id}`,
    tipo: "encaminhamento_juridico",
    origem: "legal_case_referral",
    dataHora: encaminhamento.encaminhadoEm,
    ator,
    atorPerfil,
    titulo:
      encaminhamento.status === "Aguardando aprovação"
        ? "Solicitação de encaminhamento jurídico"
        : "Encaminhamento jurídico",
    resultado: `Status: ${encaminhamento.status}`,
    observacao: observacao || undefined,
    registroOrigemId: encaminhamento.id,
  };
}

function eventoDecisaoProximoPasso(
  decisao: DecisaoProximoPassoNegociacao,
  cadastros: Cadastros,
): EventoHistoricoUnidade {
  const { ator, atorPerfil } = rotuloAutor(decisao.usuarioId, cadastros);
  const partes = [
    `Destino: ${decisao.destinoRotulo}`,
    decisao.observacoes.trim() ? decisao.observacoes.trim() : "",
    decisao.propostaId ? `Proposta: ${decisao.propostaId}` : "",
  ].filter(Boolean);
  return {
    id: `decisao-negociacao-${decisao.id}`,
    tipo: "decisao_proximo_passo_negociacao",
    origem: "negotiation_next_step_decision",
    dataHora: decisao.decididoEm,
    ator,
    atorPerfil,
    titulo: rotuloAcaoProximoPassoNegociacao(decisao.acao),
    resultado: decisao.destinoRotulo,
    observacao: partes.join(" · ") || undefined,
    proximoPasso: decisao.destinoRotulo,
    registroOrigemId: String(decisao.propostaId),
  };
}

function eventosEtapasAcordo(proposta: PropostaNegociacao, cadastros: Cadastros): EventoHistoricoUnidade[] {
  const progresso = agreementPipelineProgress(proposta);
  const eventos: EventoHistoricoUnidade[] = [];
  for (const step of progresso.steps) {
    if (step.key === "agreement" || !step.completed || !step.completedAt.trim()) continue;
    const { ator, atorPerfil } = rotuloAutor(step.completedById ?? 0, cadastros);
    eventos.push({
      id: `acordo-etapa-${proposta.id}-${step.key}`,
      tipo: "negociacao",
      origem: "negotiation_proposal",
      dataHora: step.completedAt,
      ator,
      atorPerfil,
      titulo: step.label,
      resultado: "Etapa concluída",
      observacao: step.description,
      registroOrigemId: String(proposta.id),
    });
  }
  return eventos;
}

function eventoPropostaNegociacao(proposta: PropostaNegociacao, cadastros: Cadastros): EventoHistoricoUnidade {
  const { ator, atorPerfil } = rotuloAutor(proposta.usuarioId, cadastros);
  const titulo =
    proposta.status === "Aceita"
      ? "Acordo confirmado"
      : proposta.status === "Recusada"
        ? "Proposta recusada"
        : proposta.status === "Cancelada"
          ? "Proposta cancelada"
          : "Proposta de negociação";
  const resultado = `Status: ${proposta.status} · Valor proposto: ${formatarMoeda(proposta.valorProposto)}`;
  const observacao = [
    proposta.observacoes.trim(),
    proposta.termosAprovados.trim() ? `Termos: ${proposta.termosAprovados.trim()}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    id: `proposta-${proposta.id}`,
    tipo: "negociacao",
    origem: "negotiation_proposal",
    dataHora: proposta.status === "Aceita" && proposta.acordoConfirmadoEm.trim() ? proposta.acordoConfirmadoEm : proposta.criadoEm,
    ator,
    atorPerfil,
    titulo,
    resultado,
    observacao: observacao || undefined,
    registroOrigemId: String(proposta.id),
  };
}

function dataHoraAlertaDescumprimento(resumo: ResumoAcordo): string {
  const vencidas = resumo.parcelas.filter((item) => item.status === "Vencida");
  if (vencidas.length === 0) return new Date().toISOString();
  const ultima = [...vencidas].sort((a, b) => b.vencimentoEm.localeCompare(a.vencimentoEm))[0];
  return `${ultima.vencimentoEm}T23:59:59.000Z`;
}

function eventoPagamentoAcordo(pagamento: PagamentoAcordo, cadastros: Cadastros): EventoHistoricoUnidade {
  const { ator, atorPerfil } = rotuloAutor(pagamento.registradoPorId, cadastros);
  return {
    id: `pagamento-acordo-${pagamento.id}`,
    tipo: "pagamento_acordo",
    origem: "agreement_payment",
    dataHora: pagamento.dataPagamento,
    ator,
    atorPerfil,
    titulo: `Pagamento de acordo (${pagamento.confirmacao})`,
    resultado: `Valor: ${formatarMoeda(pagamento.valor)}`,
    observacao: pagamento.referenciaComprovante.trim()
      ? `Ref.: ${pagamento.referenciaComprovante.trim()}`
      : undefined,
    registroOrigemId: pagamento.id,
  };
}

function eventoPagamento(debito: Debito): EventoHistoricoUnidade | null {
  if (debito.status !== "Pago") return null;
  const dataHora = debito.dataPagamento.trim();
  if (!dataHora) return null;
  return {
    id: `pagamento-${debito.id}`,
    tipo: "pagamento",
    origem: "debt",
    dataHora,
    ator: "Registro financeiro",
    atorPerfil: "outro",
    titulo: `Pagamento — ${debito.referencia}`,
    resultado: debito.valorPago.trim()
      ? `Valor pago: ${formatarMoeda(debito.valorPago)}`
      : `Valor: ${formatarMoeda(debito.valorAtualizado || debito.valor)}`,
    registroOrigemId: String(debito.id),
  };
}

function observacaoAlteracaoSituacaoCobranca(registro: { dadosAnteriores: string; dadosNovos: string }): string | null {
  try {
    const anterior = JSON.parse(registro.dadosAnteriores) as { situacao?: string };
    const novo = JSON.parse(registro.dadosNovos) as { situacao?: string };
    const de = anterior.situacao?.trim() || "—";
    const para = novo.situacao?.trim() || "—";
    if (de === para) return null;
    return `Situação de cobrança: ${de} → ${para}`;
  } catch {
    return null;
  }
}

function eventosAuditoriaUnidade(
  unidadeId: number,
  idsAtendimento: Set<string>,
  idsProposta: Set<string>,
  idsEncaminhamento: Set<string>,
  cadastros: Cadastros,
): EventoHistoricoUnidade[] {
  const eventos: EventoHistoricoUnidade[] = [];
  for (const registro of cadastros.auditoria) {
    if (registro.acao !== "UPDATE") continue;

    if (registro.entidade === "negotiation_proposal" && idsProposta.has(registro.registroId)) {
      if (!registro.camposAlterados.includes("status")) continue;
      const userId = Number(registro.usuarioId);
      const { ator, atorPerfil } = Number.isFinite(userId)
        ? rotuloAutor(userId, cadastros)
        : { ator: "—", atorPerfil: "outro" as const };
      eventos.push({
        id: `audit-proposta-${registro.id}`,
        tipo: "correcao_proposta",
        origem: "audit_log",
        dataHora: registro.dataHora,
        ator,
        atorPerfil,
        titulo: "Alteração de status da proposta",
        observacao: registro.camposAlterados.replaceAll("_", " "),
        registroOrigemId: registro.registroId,
      });
      continue;
    }

    if (registro.entidade === "service_ticket" && idsAtendimento.has(registro.registroId)) {
      if (registro.camposAlterados.includes("retorno_concluido")) continue;
      const userId = Number(registro.usuarioId);
      const { ator, atorPerfil } = Number.isFinite(userId)
        ? rotuloAutor(userId, cadastros)
        : { ator: "—", atorPerfil: "outro" as const };
      eventos.push({
        id: `audit-ticket-${registro.id}`,
        tipo: "correcao_atendimento",
        origem: "audit_log",
        dataHora: registro.dataHora,
        ator,
        atorPerfil,
        titulo: "Correção de atendimento",
        observacao: registro.camposAlterados.replaceAll("_", " "),
        registroOrigemId: registro.registroId,
      });
      continue;
    }

    if (registro.entidade === "legal_case_referral" && idsEncaminhamento.has(registro.registroId)) {
      if (
        !registro.camposAlterados.includes("status") &&
        !registro.camposAlterados.includes("advogado_responsavel")
      ) {
        continue;
      }
      const userId = Number(registro.usuarioId);
      const { ator, atorPerfil } = Number.isFinite(userId)
        ? rotuloAutor(userId, cadastros)
        : { ator: "—", atorPerfil: "outro" as const };
      eventos.push({
        id: `audit-juridico-${registro.id}`,
        tipo: "correcao_juridico",
        origem: "audit_log",
        dataHora: registro.dataHora,
        ator,
        atorPerfil,
        titulo: "Alteração no acompanhamento jurídico",
        observacao: registro.camposAlterados.replaceAll("_", " "),
        registroOrigemId: registro.registroId,
      });
      continue;
    }

    if (registro.entidade === "unit" && registro.registroId === String(unidadeId)) {
      if (auditoriaAberturaFechamentoPeriodoInadimplencia(registro)) continue;
      const userId = Number(registro.usuarioId);
      const { ator, atorPerfil } = Number.isFinite(userId)
        ? rotuloAutor(userId, cadastros)
        : { ator: "—", atorPerfil: "outro" as const };
      const alteracaoSituacao = registro.camposAlterados.includes("situacao")
        ? observacaoAlteracaoSituacaoCobranca(registro)
        : null;
      eventos.push({
        id: `audit-unit-${registro.id}`,
        tipo: "correcao_unidade",
        origem: "audit_log",
        dataHora: registro.dataHora,
        ator,
        atorPerfil,
        titulo: alteracaoSituacao ? "Alteração da situação de cobrança" : "Correção cadastral da unidade",
        observacao: alteracaoSituacao ?? registro.camposAlterados.replaceAll("_", " "),
        registroOrigemId: registro.registroId,
      });
    }
  }
  return eventos;
}

function ordenarEventos(a: EventoHistoricoUnidade, b: EventoHistoricoUnidade) {
  const cmp = a.dataHora.localeCompare(b.dataHora);
  if (cmp !== 0) return cmp;
  return a.id.localeCompare(b.id);
}

export async function obterHistoricoUnidade(
  userId: number,
  unidadeId: number,
  cadastros?: Cadastros,
): Promise<HistoricoUnidadeResposta> {
  let reconciliouDisparo = false;
  try {
    reconciliouDisparo = await reconciliarPalitagemDisparoUnidade(unidadeId);
  } catch (error) {
    console.warn(
      `[historico-unidade] Falha ao reconciliar palitagem de disparo da unidade ${unidadeId}:`,
      error instanceof Error ? error.message : error,
    );
  }
  let base =
    cadastros && !reconciliouDisparo
      ? cadastros
      : await loadCadastrosParaHistoricoUnidade(unidadeId);
  if (!base) {
    throw new HistoricoUnidadeServiceError("Unidade não encontrada.", 404);
  }
  const unidade = base.unidades.find((item) => item.id === unidadeId);
  if (!unidade) {
    throw new HistoricoUnidadeServiceError("Unidade não encontrada.", 404);
  }
  await assertAcessoHistorico(userId, unidade, base);
  if (reconciliouDisparo) {
    const atualizado = await loadCadastrosParaHistoricoUnidade(unidadeId);
    if (atualizado) base = atualizado;
  }
  const condominio = base.condominios.find((item) => item.id === unidade.condominioId);
  const atendimentos = base.atendimentos.filter((item) => Number(item.unidadeId) === unidadeId);
  const debitos = base.debitos.filter((item) => item.unidadeId === unidadeId);
  const debitosAbertos = debitos.filter(debitoEmAberto);
  const valorAberto = debitosAbertos.reduce(
    (sum, item) => sum + persistedDebtBalanceAmount(item),
    0,
  );
  const ultimoContato =
    atendimentos.length > 0
      ? [...atendimentos].sort((a, b) => b.dataHora.localeCompare(a.dataHora))[0]?.dataHora ?? null
      : null;

  const vigente = atribuicaoVigente(base, unidadeId);
  const usuarioVigente =
    vigente != null ? base.usuarios.find((item) => item.id === vigente.atendenteId) : undefined;
  const reResponsavel = usuarioVigente ? codigoReDoUsuario(usuarioVigente) : null;

  const referencia: HistoricoUnidadeReferencia = {
    unidade: {
      id: unidade.id,
      condominioId: unidade.condominioId,
      identificacao: unidade.identificacao,
      bloco: unidade.bloco,
      tipo: unidade.tipo,
      status: unidade.status,
      situacao: unidade.situacao,
    },
    condominio: {
      id: unidade.condominioId,
      nome: condominio?.nome ?? "—",
    },
    cobranca: {
      situacao: unidade.situacao,
      reResponsavel,
      totalTentativas: atendimentos.length,
      ultimoContato,
      debitosAbertos: debitosAbertos.length,
      valorAberto,
    },
    debitos: [...debitos]
      .sort((a, b) => b.dataVencimento.localeCompare(a.dataVencimento))
      .map((item) => ({
        id: item.id,
        referencia: item.referencia,
        status: item.status,
        dataVencimento: item.dataVencimento,
        valorAtualizado: item.valorAtualizado,
      })),
  };

  const propostas = base.propostasNegociacao.filter((item) => item.unidadeId === unidadeId);
  const encaminhamentos = base.encaminhamentosJuridicos.filter((item) => item.unidadeId === unidadeId);
  const idsAtendimento = new Set(atendimentos.map((item) => item.id));
  const idsProposta = new Set(propostas.map((item) => String(item.id)));
  const idsEncaminhamento = new Set(encaminhamentos.map((item) => item.id));
  const eventos: EventoHistoricoUnidade[] = [];

  for (const atendimento of atendimentos) {
    eventos.push(...eventosDeTentativa(atendimento, base));
  }

  for (const registro of base.atribuicoesCobranca.filter((item) => item.unidadeId === unidadeId)) {
    eventos.push(eventoRedistribuicao(registro, base));
  }

  for (const encaminhamento of encaminhamentos) {
    eventos.push(eventoEncaminhamentoJuridico(encaminhamento, base));
  }

  const decisoesProximoPasso = await listNextStepDecisionsByUnit(unidadeId);
  for (const decisao of decisoesProximoPasso) {
    eventos.push(eventoDecisaoProximoPasso(decisao, base));
  }

  for (const proposta of propostas) {
    eventos.push(eventoPropostaNegociacao(proposta, base));
    eventos.push(...eventosEtapasAcordo(proposta, base));
    if (proposta.status === "Aceita") {
      const parcelas = base.parcelasAcordo.filter((item) => item.propostaId === proposta.id);
      const pagamentosAcordo = base.pagamentosAcordo.filter((item) => item.propostaId === proposta.id);
      const resumo = calcularResumoAcordo(proposta, parcelas, pagamentosAcordo);
      if (resumo.potencialDescumprimento) {
        eventos.push({
          id: `acordo-alerta-${proposta.id}`,
          tipo: "negociacao",
          origem: "negotiation_proposal",
          dataHora: dataHoraAlertaDescumprimento(resumo),
          ator: "Sistema",
          atorPerfil: "outro",
          titulo: "Acordo — potencial descumprimento",
          resultado: `${resumo.parcelasVencidas} parcela(s) vencida(s) sem quitação confirmada`,
          observacao: "Indício operacional; não marca acordo como quebrado.",
          registroOrigemId: String(proposta.id),
        });
      }
    }
  }

  for (const pagamento of base.pagamentosAcordo.filter((item) => item.unidadeId === unidadeId)) {
    eventos.push(eventoPagamentoAcordo(pagamento, base));
  }

  for (const debito of debitos) {
    const pagamento = eventoPagamento(debito);
    if (pagamento) eventos.push(pagamento);
  }

  const debtIdsUnidade = debitos.map((item) => item.id);
  const alteracoesSituacao = await listDebtOperationalSituationChangesByDebtIds(debtIdsUnidade);
  for (const registro of alteracoesSituacao) {
    const debitoRef = debitos.find((item) => item.id === registro.debtId);
    const { ator, atorPerfil } = rotuloAutor(registro.usuarioId, base);
    eventos.push({
      id: `sit-operacional-${registro.id}`,
      tipo: "correcao_unidade",
      origem: "debt",
      dataHora: registro.alteradoEm,
      ator,
      atorPerfil,
      titulo: `Situação operacional — ${debitoRef?.referencia ?? `débito ${registro.debtId}`}`,
      resultado: `${registro.situacaoAnterior ?? "—"} → ${registro.situacaoNova}`,
      observacao: registro.observacoes.trim() || undefined,
      registroOrigemId: String(registro.debtId),
    });
  }

  const idsPagamentoDebito = new Set(
    eventos
      .filter((item) => item.tipo === "pagamento" && item.origem === "debt")
      .map((item) => item.registroOrigemId),
  );
  const quitacoes = await listSettlementsByUnit(unidadeId);
  for (const quitacao of quitacoes) {
    if (idsPagamentoDebito.has(String(quitacao.debtId))) continue;
    const debitoRef = debitos.find((item) => item.id === quitacao.debtId);
    const { ator, atorPerfil } = rotuloAutor(quitacao.confirmedByUserId, base);
    const observacao = [quitacao.notes?.trim(), quitacao.proposalId ? `Proposta ${quitacao.proposalId}` : ""]
      .filter(Boolean)
      .join(" · ");
    eventos.push({
      id: `quitacao-debito-${quitacao.debtId}-${quitacao.settledAt}`,
      tipo: "pagamento",
      origem: "debt",
      dataHora: quitacao.settledAt,
      ator,
      atorPerfil,
      titulo: `Quitação confirmada — ${debitoRef?.referencia ?? `débito ${quitacao.debtId}`}`,
      resultado: `Valor quitado: ${formatarMoeda(quitacao.paidAmount)}`,
      observacao: observacao || undefined,
      registroOrigemId: String(quitacao.debtId),
    });
  }

  eventos.push(...eventosAuditoriaUnidade(unidadeId, idsAtendimento, idsProposta, idsEncaminhamento, base));

  eventos.sort(ordenarEventos);

  return { referencia, eventos };
}
