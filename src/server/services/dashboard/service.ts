import { debitoAbertoNaData, diasDeAtraso, escopoCondominios, escopoUnidades, faixasAtraso, iniciaisNome, type Cadastros, grupoDebito, gruposDebito, hojeIso, LIMITE_AMIGAVEL_DIAS, type Debito } from "@/data/catalogo";
import {
  delinquencyTrackingDaysForCondominiumId,
  isAboveDelinquencyTrackingLimit,
} from "@/lib/inadimplencia/delinquency-tracking";
import type { DebitoIndicadores } from "@/shared/types/dashboard";
import { calcularIndicadoresInadimplencia, somarValorAtualizado } from "@/lib/debitos/indicadores";
import { percentuaisInadimplenciaCondominio } from "@/lib/debitos/percentual-inadimplencia";
import { resumoFilaCobrancaComCadastros } from "@/lib/fila/service";
import { calcularResumoAcordo } from "@/lib/acordos/resumo";
import { listarEncaminhamentosJuridicos } from "@/lib/juridico/service";
import { listarPropostasNegociacao } from "@/lib/negociacoes/service";
import { resolverPerfilOperacional } from "@/lib/perfil-operacional";
import { temPermissao, usuarioRestritoCarteiraVigente } from "@/lib/permissions/check";
import { permissoesDoUsuarioId } from "@/lib/permissions/access";
import type { DashboardRetornoResumo, MetaPainelIndicadores } from "@/shared/types/dashboard";
import type { RetornoAgendaItem } from "@/shared/types/retornos";
import { agruparRetornosPorUnidade } from "@/shared/lib/agrupar-retornos-por-unidade";
import { metaDashboard } from "@/lib/indicadores/helpers";
import { loadCadastrosParaDashboard } from "@/lib/db/cadastros-scope";
import { listarRetornosAgenda } from "@/lib/retornos/service";
import {
  contarIndicadoresOperacionaisAtendente,
  type IndicadoresOperacionaisAtendente,
} from "@/lib/dashboard/indicadores-operacionais-atendente";
import type { DashboardGraficosAtendente, DashboardOperacaoSemana, GraficoEvolucaoMes } from "@/shared/types/dashboard";

export class DashboardServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type {
  DashboardAdministradora,
  DashboardAdvogado,
  DashboardAdvogadoBarra,
  DashboardAtendente,
  DashboardDistribuicaoValor,
  DashboardGraficosAtendente,
  DashboardNegociacaoPendente,
  DashboardNegociacoesAdvogado,
  DashboardOperacaoSemana,
  DashboardPayload,
  DashboardPerfil,
  DashboardRankingCondominio,
  DashboardRetornoLinha,
  DashboardRetornoResumo,
  DashboardSerieDia,
  GraficoEvolucaoMes,
} from "@/shared/types/dashboard";

let cadastrosDashboard: Cadastros | null = null;

function cadastrosDash(): Cadastros {
  if (!cadastrosDashboard) {
    throw new DashboardServiceError("Catálogo não carregado.", 503);
  }
  return cadastrosDashboard;
}

function resolverPerfil(userId: number): DashboardPerfil {
  const perm = permissoesDoUsuarioId(userId, cadastrosDash());
  if (temPermissao(perm, "usuarios", "criar")) return "administradora";
  if (temPermissao(perm, "juridico", "ler") && temPermissao(perm, "condominios", "ler")) return "advogado";
  return "atendente";
}

function cargoDoUsuario(userId: number) {
  const cadastros = cadastrosDash();
  const usuario = cadastros.usuarios.find((item) => item.id === userId);
  const cargo = usuario ? cadastros.cargos.find((item) => item.id === usuario.cargoId) : undefined;
  return cargo?.nome ?? "—";
}

function periodoUltimos7Dias(hoje: string) {
  const fim = hoje;
  const inicioDate = new Date(`${hoje}T12:00:00`);
  inicioDate.setDate(inicioDate.getDate() - 6);
  const inicio = inicioDate.toISOString().slice(0, 10);
  return { inicio, fim };
}

function atendimentoNoPeriodo(dia: string, periodo: { inicio: string; fim: string }) {
  if (periodo.inicio && dia < periodo.inicio) return false;
  if (periodo.fim && dia > periodo.fim) return false;
  return true;
}

function resolverPeriodoOperacao(
  input: { operacaoDe?: string; operacaoAte?: string } | undefined,
  hoje: string,
): { inicio: string; fim: string } {
  const inicio = input?.operacaoDe?.trim() ?? "";
  const fim = input?.operacaoAte?.trim() ?? "";
  if (inicio || fim) {
    return { inicio, fim: fim || hoje };
  }
  return periodoUltimos7Dias(hoje);
}

function atendimentosEscopoDashboard(userId: number) {
  const cadastros = cadastrosDash();
  const perm = permissoesDoUsuarioId(userId, cadastros);
  let lista = cadastros.atendimentos;
  if (usuarioRestritoCarteiraVigente(perm)) {
    lista = lista.filter((item) => item.usuarioId === userId);
  }
  return lista;
}

function debitosEscopoDashboard(userId: number): Debito[] {
  const cadastros = cadastrosDash();
  const idsCondominio = new Set(escopoCondominios(cadastros, userId).map((item) => item.id));
  return cadastros.debitos.filter((item) => idsCondominio.has(item.condominioId));
}

async function calcularOperacaoSemana(
  userId: number,
  periodo: { inicio: string; fim: string },
): Promise<DashboardOperacaoSemana> {
  const todosAtendimentos = atendimentosEscopoDashboard(userId);
  const atendimentos = todosAtendimentos.filter((item) =>
    atendimentoNoPeriodo(item.dataHora.slice(0, 10), periodo),
  );
  const responderam = atendimentos.filter((item) => item.respondeu === "Sim").length;
  const taxaResposta = atendimentos.length ? (responderam / atendimentos.length) * 100 : null;
  const unidadesContatadas = new Set(atendimentos.map((item) => item.unidadeId)).size;
  const retornosAgenda = await listarRetornosAgenda(userId, { estado: "pendente" }, undefined, cadastrosDash());
  const retornosPendentes = retornosAgenda.total;

  const serieMapa = new Map<string, { quantidade: number; respostas: number }>();
  for (const item of atendimentos) {
    const dia = item.dataHora.slice(0, 10);
    const atual = serieMapa.get(dia) ?? { quantidade: 0, respostas: 0 };
    atual.quantidade += 1;
    if (item.respondeu === "Sim") atual.respostas += 1;
    serieMapa.set(dia, atual);
  }

  const serie: DashboardSerieDia[] = [];
  if (periodo.inicio && periodo.fim) {
    const cursor = new Date(`${periodo.inicio}T12:00:00`);
    const fim = new Date(`${periodo.fim}T12:00:00`);
    const diasSpan = Math.round((fim.getTime() - cursor.getTime()) / 86_400_000) + 1;
    if (diasSpan > 0 && diasSpan <= 16) {
      while (cursor <= fim) {
        const dia = cursor.toISOString().slice(0, 10);
        const ponto = serieMapa.get(dia);
        serie.push({
          dia,
          quantidade: ponto?.quantidade ?? 0,
          respostas: ponto?.respostas ?? 0,
        });
        cursor.setDate(cursor.getDate() + 1);
      }
    } else {
      for (const [dia, ponto] of [...serieMapa.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        serie.push({ dia, quantidade: ponto.quantidade, respostas: ponto.respostas });
      }
    }
  } else {
    for (const [dia, ponto] of [...serieMapa.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      serie.push({ dia, quantidade: ponto.quantidade, respostas: ponto.respostas });
    }
  }

  const porUsuario = new Map<number, { atendimentos: number; respostas: number; resolvidos: number }>();
  for (const item of atendimentos) {
    const atual = porUsuario.get(item.usuarioId) ?? { atendimentos: 0, respostas: 0, resolvidos: 0 };
    atual.atendimentos += 1;
    if (item.respondeu === "Sim") atual.respostas += 1;
    if (item.status === "Resolvido") atual.resolvidos += 1;
    porUsuario.set(item.usuarioId, atual);
  }
  const cadastros = cadastrosDash();
  const colaboradores = [...porUsuario.entries()]
    .map(([usuarioId, contagem]) => {
      const nome = cadastros.usuarios.find((item) => item.id === usuarioId)?.nome?.trim() || "Sem nome";
      return {
        usuarioId,
        nome,
        iniciais: iniciaisNome(nome),
        atendimentos: contagem.atendimentos,
        respostas: contagem.respostas,
        resolvidos: contagem.resolvidos,
        taxaResposta: contagem.atendimentos > 0 ? (contagem.respostas / contagem.atendimentos) * 100 : null,
      };
    })
    .sort((a, b) => b.atendimentos - a.atendimentos || (b.taxaResposta ?? -1) - (a.taxaResposta ?? -1));

  return {
    periodo,
    contatos: atendimentos.length,
    responderam,
    taxaResposta,
    unidadesContatadas,
    retornosPendentes,
    serie,
    colaboradores,
  };
}

/** Home atendente — só taxa de resposta; evita segunda ida à agenda de retornos e série/colaboradores. */
function calcularOperacaoAtendenteHome(
  userId: number,
  periodo: { inicio: string; fim: string },
  retornosPendentes: number,
): DashboardOperacaoSemana {
  const atendimentos = atendimentosEscopoDashboard(userId).filter((item) =>
    atendimentoNoPeriodo(item.dataHora.slice(0, 10), periodo),
  );
  const responderam = atendimentos.filter((item) => item.respondeu === "Sim").length;
  const taxaResposta = atendimentos.length ? (responderam / atendimentos.length) * 100 : null;
  return {
    periodo,
    contatos: atendimentos.length,
    responderam,
    taxaResposta,
    unidadesContatadas: new Set(atendimentos.map((item) => item.unidadeId)).size,
    retornosPendentes,
    serie: [],
    colaboradores: [],
  };
}

const INDICADORES_LINK_DEBITOS_ATENDENTE: DebitoIndicadores = {
  totalOriginal: 0,
  totalAtualizado: 0,
  ateLimite: 0,
  acimaLimite: 0,
  unidadesDevedoras: 0,
  percentualUnidades: null,
  percentualValor: null,
  valorVencidoNaoPagoPeriodo: 0,
  valorTotalEmitidoPeriodo: null,
  quantidadeEmAberto: 0,
};

/** Exibe atalho para `/debitos`; números completos ficam na tela de inadimplência. */
function indicadoresAtendenteHome(userId: number): DebitoIndicadores | null {
  const perm = permissoesDoUsuarioId(userId, cadastrosDash());
  if (!temPermissao(perm, "debitos", "ler")) return null;
  return INDICADORES_LINK_DEBITOS_ATENDENTE;
}

function debitosAbertosEscopo(userId: number, dataBase: string): Debito[] {
  return debitosEscopoDashboard(userId).filter((item) => debitoAbertoNaData(item, dataBase));
}

function rankingCondominios(
  userId: number,
  dataBase: string,
  _limiteDias: number,
): DashboardRankingCondominio[] {
  const cadastros = cadastrosDash();
  const debitos = debitosAbertosEscopo(userId, dataBase);
  const idsCondominio = new Set(debitos.map((item) => item.condominioId));

  return [...idsCondominio]
    .map((condominioId) => {
      const itens = debitos.filter((item) => item.condominioId === condominioId);
      const unidadesTotal = escopoUnidades(cadastros, userId).filter((item) => item.condominioId === condominioId)
        .length;
      const condominio = cadastros.condominios.find((item) => item.id === condominioId);
      const pct = percentuaisInadimplenciaCondominio(itens, dataBase, condominio, unidadesTotal);
      return {
        condominioId,
        nome: condominio?.nome ?? "—",
        valor: somarValorAtualizado(itens),
        unidadesDevedoras: pct.unidadesDevedoras,
        unidadesTotal: pct.unidadesTotal,
        percentualUnidades: pct.percentualUnidades,
        percentualValor: pct.percentualValor,
      };
    })
    .sort((a, b) => b.valor - a.valor);
}

function distribuicaoGrupos(debitos: Debito[], totalAberto: number): DashboardDistribuicaoValor[] {
  return gruposDebito.map((grupo) => {
    const itens = debitos.filter((item) => grupoDebito(item.descricao) === grupo);
    const valor = somarValorAtualizado(itens);
    return {
      nome: grupo,
      valor,
      percentual: totalAberto > 0 ? (valor / totalAberto) * 100 : null,
    };
  });
}

function distribuicaoFaixas(debitos: Debito[], dataBase: string, totalAberto: number): DashboardDistribuicaoValor[] {
  return faixasAtraso.map((faixa) => {
    const itens = debitos.filter((item) => {
      const dias = diasDeAtraso(item.dataVencimento, dataBase);
      return dias >= faixa.min && dias <= faixa.max;
    });
    const valor = somarValorAtualizado(itens);
    return {
      nome: faixa.label,
      valor,
      percentual: totalAberto > 0 ? (valor / totalAberto) * 100 : null,
    };
  });
}

function distribuicaoAdvogados(
  userId: number,
  debitos: Debito[],
  dataBase: string,
  limiteDias: number,
): DashboardAdvogadoBarra[] {
  const cadastros = cadastrosDash();
  const condominios = escopoCondominios(cadastros, userId);
  const advogados = [...new Set(condominios.flatMap((item) => item.advogados))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );

  return advogados
    .map((nome) => {
      const ids = new Set(
        condominios.filter((item) => item.advogados.includes(nome)).map((item) => item.id),
      );
      const itens = debitos.filter((item) => ids.has(item.condominioId));
      const valor = somarValorAtualizado(itens);
      const ateLimite = somarValorAtualizado(
        itens.filter((item) => {
          const prazo = delinquencyTrackingDaysForCondominiumId(item.condominioId, cadastros);
          const dias = diasDeAtraso(item.dataVencimento, dataBase);
          return !isAboveDelinquencyTrackingLimit(dias, prazo);
        }),
      );
      const acimaLimite = somarValorAtualizado(
        itens.filter((item) => {
          const prazo = delinquencyTrackingDaysForCondominiumId(item.condominioId, cadastros);
          const dias = diasDeAtraso(item.dataVencimento, dataBase);
          return isAboveDelinquencyTrackingLimit(dias, prazo);
        }),
      );
      return { nome, valor, ateLimite, acimaLimite };
    })
    .filter((linha) => linha.valor > 0)
    .sort((a, b) => b.valor - a.valor);
}

function mapRetornoItens(
  itens: Array<RetornoAgendaItem & { retornosAdicionais?: number }>,
  limite = 12,
): DashboardRetornoLinha[] {
  return itens.slice(0, limite).map((item) => ({
    atendimentoId: item.atendimentoId,
    unidadeId: item.unidadeId,
    dataPrevista: item.dataPrevista,
    unidadeLabel: item.unidadeLabel,
    codigoRe: item.codigoRe,
    proximaAcao: item.proximaAcao || item.observacao || "—",
    situacaoAgenda: item.situacaoAgenda,
    retornosAdicionais: item.retornosAdicionais,
  }));
}

function resumoRetornosPorUnidade(
  itens: Array<RetornoAgendaItem & { retornosAdicionais?: number }>,
): DashboardRetornoResumo {
  return {
    atrasados: itens.filter((item) => item.situacaoAgenda === "atrasado").length,
    hoje: itens.filter((item) => item.situacaoAgenda === "hoje").length,
    proximos: itens.filter(
      (item) => item.situacaoAgenda === "semana" || item.situacaoAgenda === "agendado",
    ).length,
    concluidos: 0,
  };
}

async function retornosPendentesDashboard(userId: number) {
  const resultado = await listarRetornosAgenda(
    userId,
    { estado: "pendente" },
    { page: 1, pageSize: 100 },
    cadastrosDash(),
  );
  const agrupados = agruparRetornosPorUnidade(resultado.itens);
  return {
    resumo: resumoRetornosPorUnidade(agrupados),
    itens: mapRetornoItens(agrupados),
    totalPendentes: resultado.total,
  };
}

function indicadoresEscopo(
  userId: number,
  dataBase: string,
  limiteDias: number,
): DebitoIndicadores | null {
  const cadastros = cadastrosDash();
  const perm = permissoesDoUsuarioId(userId, cadastros);
  if (!temPermissao(perm, "debitos", "ler")) return null;
  const unidadesCarteira = escopoUnidades(cadastros, userId).length;
  const condominiosNoRecorte = escopoCondominios(cadastros, userId);
  return calcularIndicadoresInadimplencia({
    debitos: debitosEscopoDashboard(userId),
    dataBase,
    limiteDias,
    unidadesCarteira,
    catalog: cadastros,
    condominiosNoRecorte,
  });
}

async function resumoJuridico(userId: number) {
  const cadastros = cadastrosDash();
  const perm = permissoesDoUsuarioId(userId, cadastros);
  if (!temPermissao(perm, "juridico", "ler")) return null;
  let lista = await listarEncaminhamentosJuridicos(userId);
  if (resolverPerfilOperacional(perm) === "advogado") {
    const usuario = cadastros.usuarios.find((item) => item.id === userId);
    const nome = usuario?.nome?.trim();
    if (nome) lista = lista.filter((item) => item.advogadoResponsavel === nome);
  }
  const abertos = lista.filter((item) => item.status !== "Arquivado" && item.status !== "Retornado à cobrança amigável");
  const mapa = new Map<string, number>();
  for (const item of lista) {
    mapa.set(item.status, (mapa.get(item.status) ?? 0) + 1);
  }
  const porStatus = [...mapa.entries()]
    .map(([status, quantidade]) => ({ status, quantidade }))
    .sort((a, b) => b.quantidade - a.quantidade);
  return { total: lista.length, abertos: abertos.length, porStatus };
}

async function resumoNegociacoesAdvogado(userId: number): Promise<DashboardNegociacoesAdvogado | null> {
  const cadastros = cadastrosDash();
  const perm = permissoesDoUsuarioId(userId, cadastros);
  if (!temPermissao(perm, "negociacoes", "ler")) return null;

  const lista = await listarPropostasNegociacao(userId);
  const minhas = lista.filter((item) => item.advogadoResponsavelId === userId);
  const emAnalise = minhas.filter((item) => item.status === "Em análise");

  let parcelasVencidas = 0;
  let acordosComDescumprimento = 0;
  for (const proposta of minhas.filter((item) => item.status === "Aceita")) {
    const parcelas = cadastros.parcelasAcordo.filter((item) => item.propostaId === proposta.id);
    const pagamentos = cadastros.pagamentosAcordo.filter((item) => item.propostaId === proposta.id);
    const resumo = calcularResumoAcordo(proposta, parcelas, pagamentos);
    parcelasVencidas += resumo.parcelasVencidas;
    if (resumo.potencialDescumprimento) acordosComDescumprimento += 1;
  }

  return {
    total: minhas.length,
    emAnalise: emAnalise.length,
    aceitas: minhas.filter((item) => item.status === "Aceita").length,
    parcelasVencidas,
    acordosComDescumprimento,
    pendentesAnalise: emAnalise.slice(0, 6).map((item) => ({
      id: item.id,
      unidadeId: item.unidadeId,
      condominioId: item.condominioId,
      criadoEm: item.criadoEm,
      valorProposto: item.valorProposto,
    })),
  };
}

export async function obterDashboard(
  userId: number,
  input?: { dataBase?: string; limiteDias?: number; operacaoDe?: string; operacaoAte?: string },
): Promise<DashboardPayload> {
  cadastrosDashboard = await loadCadastrosParaDashboard(userId);
  const perm = permissoesDoUsuarioId(userId, cadastrosDashboard);
  if (!temPermissao(perm, "dashboard", "ler")) {
    throw new DashboardServiceError("Sem permissão para consultar o dashboard.", 403);
  }

  const dataBase = input?.dataBase?.trim() || hojeIso();
  const limiteDias =
    input?.limiteDias != null && Number.isFinite(input.limiteDias) && input.limiteDias >= 1
      ? input.limiteDias
      : LIMITE_AMIGAVEL_DIAS;
  const hoje = hojeIso();
  const periodoOperacao = resolverPeriodoOperacao(input, hoje);
  const perfil = resolverPerfil(userId);
  const cargoNome = cargoDoUsuario(userId);
  const comum = { dataBase, limiteDias, cargoNome, meta: metaDashboard(dataBase, limiteDias) };

  if (perfil === "administradora") {
    const indicadores = indicadoresEscopo(userId, dataBase, limiteDias);
    if (!indicadores) {
      throw new DashboardServiceError("Indicadores de inadimplência indisponíveis para este perfil.", 500);
    }
    const debitos = debitosAbertosEscopo(userId, dataBase);
    const totalAberto = indicadores.totalAtualizado;
    const parteJuridicaPercentual = totalAberto > 0 ? (indicadores.acimaLimite / totalAberto) * 100 : null;
    const operacao = await calcularOperacaoSemana(userId, periodoOperacao);

    return {
      perfil,
      ...comum,
      indicadores,
      operacao,
      rankingCondominio: rankingCondominios(userId, dataBase, limiteDias).slice(0, 12),
      porGrupo: distribuicaoGrupos(debitos, totalAberto),
      porFaixa: distribuicaoFaixas(debitos, dataBase, totalAberto),
      porAdvogado: distribuicaoAdvogados(userId, debitos, dataBase, limiteDias),
      parteJuridicaPercentual,
    };
  }

  if (perfil === "atendente") {
    const cadastros = cadastrosDash();
    const atendimentosHoje = atendimentosEscopoDashboard(userId).filter(
      (item) => item.dataHora.slice(0, 10) === hoje,
    ).length;
    const indicadoresOperacionais = contarIndicadoresOperacionaisAtendente(userId, periodoOperacao, cadastros);
    const fila = resumoFilaCobrancaComCadastros(userId, cadastros);
    const retornos = await retornosPendentesDashboard(userId);
    const operacao = calcularOperacaoAtendenteHome(userId, periodoOperacao, retornos.totalPendentes);
    return {
      perfil,
      ...comum,
      fila,
      atendimentosHoje,
      operacao,
      indicadoresOperacionais,
      retornos: { resumo: retornos.resumo, itens: retornos.itens },
      indicadores: indicadoresAtendenteHome(userId),
      graficos: null,
    };
  }

  const cadastros = cadastrosDash();
  const condominiosEscopo = escopoCondominios(cadastros, userId);
  const retornos =
    temPermissao(perm, "atendimentos", "ler") ? await retornosPendentesDashboard(userId) : null;

  return {
    perfil: "advogado",
    ...comum,
    condominios: {
      total: condominiosEscopo.length,
      itens: condominiosEscopo.map((item) => ({ id: item.id, nome: item.nome, status: item.status })),
    },
    indicadores: indicadoresEscopo(userId, dataBase, limiteDias),
    rankingCondominio: rankingCondominios(userId, dataBase, limiteDias).slice(0, 10),
    juridico: await resumoJuridico(userId),
    negociacoes: await resumoNegociacoesAdvogado(userId),
    retornos,
  };
}
