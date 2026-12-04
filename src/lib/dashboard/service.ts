import { debitoAbertoNaData, diasDeAtraso, escopoCondominios, escopoUnidades, faixasAtraso, type Cadastros, grupoDebito, gruposDebito, hojeIso, LIMITE_AMIGAVEL_DIAS, type Debito } from "@/data/catalogo";
import {
  delinquencyTrackingDaysForCondominiumId,
  isAboveDelinquencyTrackingLimit,
} from "@/lib/inadimplencia/delinquency-tracking";
import { listarAtendimentos } from "@/lib/atendimentos/service";
import type { DebitoIndicadores } from "@/lib/debitos/indicadores";
import { somarValorAtualizadoSemDuplicata } from "@/lib/debitos/indicadores";
import { percentuaisInadimplenciaCondominio } from "@/lib/debitos/percentual-inadimplencia";
import { listarDebitos, obterIndicadoresDebitos } from "@/lib/debitos/service";
import { resumoFilaCobranca } from "@/lib/fila/service";
import { calcularResumoAcordo } from "@/lib/acordos/resumo";
import { listarEncaminhamentosJuridicos } from "@/lib/juridico/service";
import { listarPropostasNegociacao } from "@/lib/negociacoes/service";
import { resolverPerfilOperacional } from "@/lib/perfil-operacional";
import { temPermissao } from "@/lib/permissions/check";
import { permissoesDoUsuarioId } from "@/lib/permissions/usuario";
import type { MetaPainelIndicadores } from "@/lib/indicadores/meta";
import { metaDashboard } from "@/lib/indicadores/meta";
import { loadFullOperationalCadastros } from "@/lib/db/cadastros-scope";
import { listarRetornosAgenda, type RetornoAgendaItem } from "@/lib/retornos/service";
import {
  contarIndicadoresOperacionaisAtendente,
  type IndicadoresOperacionaisAtendente,
} from "@/lib/dashboard/indicadores-operacionais-atendente";
import {
  evolucaoCarteiraMensal,
  montarGraficosAtendente,
  type DashboardGraficosAtendente,
  type GraficoEvolucaoMes,
} from "@/lib/dashboard/graficos-atendente";

export class DashboardServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type DashboardPerfil = "administradora" | "atendente" | "advogado";

export type DashboardRetornoResumo = {
  atrasados: number;
  hoje: number;
  proximos: number;
  concluidos: number;
};

export type DashboardRetornoLinha = {
  atendimentoId: string;
  unidadeId: number;
  dataPrevista: string;
  unidadeLabel: string;
  codigoRe: string | null;
  proximaAcao: string;
  situacaoAgenda: RetornoAgendaItem["situacaoAgenda"];
};

export type DashboardRankingCondominio = {
  condominioId: number;
  nome: string;
  valor: number;
  unidadesDevedoras: number;
  unidadesTotal: number;
  percentualUnidades: number | null;
  percentualValor: number | null;
};

export type DashboardSerieDia = {
  dia: string;
  quantidade: number;
  respostas: number;
};

export type DashboardDistribuicaoValor = {
  nome: string;
  valor: number;
  percentual: number | null;
};

export type DashboardAdvogadoBarra = {
  nome: string;
  valor: number;
  ateLimite: number;
  acimaLimite: number;
};

export type DashboardOperacaoSemana = {
  periodo: { inicio: string; fim: string };
  contatos: number;
  responderam: number;
  taxaResposta: number | null;
  unidadesContatadas: number;
  retornosPendentes: number;
  serie: DashboardSerieDia[];
};

type DashboardComum = {
  perfil: DashboardPerfil;
  dataBase: string;
  limiteDias: number;
  cargoNome: string;
  meta: MetaPainelIndicadores;
};

export type DashboardAdministradora = DashboardComum & {
  perfil: "administradora";
  indicadores: DebitoIndicadores;
  fila: { emCobranca: number; semResponsavel: number; retornosHoje: number };
  operacao: DashboardOperacaoSemana;
  retornos: { resumo: DashboardRetornoResumo; itens: DashboardRetornoLinha[] };
  rankingCondominio: DashboardRankingCondominio[];
  porGrupo: DashboardDistribuicaoValor[];
  porFaixa: DashboardDistribuicaoValor[];
  porAdvogado: DashboardAdvogadoBarra[];
  parteJuridicaPercentual: number | null;
  evolucaoMensal: GraficoEvolucaoMes[];
};

export type DashboardAtendente = DashboardComum & {
  perfil: "atendente";
  fila: { emCobranca: number; semResponsavel: number; retornosHoje: number };
  atendimentosHoje: number;
  operacao: DashboardOperacaoSemana;
  indicadoresOperacionais: IndicadoresOperacionaisAtendente;
  retornos: { resumo: DashboardRetornoResumo; itens: DashboardRetornoLinha[] };
  indicadores: DebitoIndicadores | null;
  graficos: DashboardGraficosAtendente | null;
};

export type DashboardNegociacaoPendente = {
  id: string;
  unidadeId: number;
  condominioId: number;
  criadoEm: string;
  valorProposto: string;
};

export type DashboardNegociacoesAdvogado = {
  total: number;
  emAnalise: number;
  aceitas: number;
  parcelasVencidas: number;
  acordosComDescumprimento: number;
  pendentesAnalise: DashboardNegociacaoPendente[];
};

export type DashboardAdvogado = DashboardComum & {
  perfil: "advogado";
  condominios: { total: number; itens: { id: number; nome: string; status: string }[] };
  indicadores: DebitoIndicadores | null;
  rankingCondominio: DashboardRankingCondominio[];
  juridico: {
    total: number;
    abertos: number;
    porStatus: { status: string; quantidade: number }[];
  } | null;
  negociacoes: DashboardNegociacoesAdvogado | null;
  retornos: { resumo: DashboardRetornoResumo; itens: DashboardRetornoLinha[] } | null;
};

export type DashboardPayload = DashboardAdministradora | DashboardAtendente | DashboardAdvogado;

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

async function calcularOperacaoSemana(userId: number, hoje: string): Promise<DashboardOperacaoSemana> {
  const periodo = periodoUltimos7Dias(hoje);
  const atendimentos = (await listarAtendimentos(userId)).filter((item) => {
    const dia = item.dataHora.slice(0, 10);
    return dia >= periodo.inicio && dia <= periodo.fim;
  });
  const responderam = atendimentos.filter((item) => item.respondeu === "Sim").length;
  const taxaResposta = atendimentos.length ? (responderam / atendimentos.length) * 100 : null;
  const unidadesContatadas = new Set(atendimentos.map((item) => item.unidadeId)).size;
  const retornosAgenda = await listarRetornosAgenda(userId, { estado: "pendente" });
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

  return {
    periodo,
    contatos: atendimentos.length,
    responderam,
    taxaResposta,
    unidadesContatadas,
    retornosPendentes,
    serie,
  };
}

async function debitosAbertosEscopo(userId: number, dataBase: string): Promise<Debito[]> {
  return (await listarDebitos(userId)).filter((item) => debitoAbertoNaData(item, dataBase));
}

async function rankingCondominios(
  userId: number,
  dataBase: string,
  _limiteDias: number,
): Promise<DashboardRankingCondominio[]> {
  const cadastros = cadastrosDash();
  const debitos = await debitosAbertosEscopo(userId, dataBase);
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
        valor: somarValorAtualizadoSemDuplicata(itens),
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
    const valor = somarValorAtualizadoSemDuplicata(itens);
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
    const valor = somarValorAtualizadoSemDuplicata(itens);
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
      const valor = somarValorAtualizadoSemDuplicata(itens);
      const ateLimite = somarValorAtualizadoSemDuplicata(
        itens.filter((item) => {
          const prazo = delinquencyTrackingDaysForCondominiumId(item.condominioId, cadastros);
          const dias = diasDeAtraso(item.dataVencimento, dataBase);
          return !isAboveDelinquencyTrackingLimit(dias, prazo);
        }),
      );
      const acimaLimite = somarValorAtualizadoSemDuplicata(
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

function mapRetornoItens(itens: RetornoAgendaItem[], limite = 12): DashboardRetornoLinha[] {
  return itens.slice(0, limite).map((item) => ({
    atendimentoId: item.atendimentoId,
    unidadeId: item.unidadeId,
    dataPrevista: item.dataPrevista,
    unidadeLabel: item.unidadeLabel,
    codigoRe: item.codigoRe,
    proximaAcao: item.proximaAcao || item.observacao || "—",
    situacaoAgenda: item.situacaoAgenda,
  }));
}

async function retornosPendentesDashboard(userId: number) {
  const resultado = await listarRetornosAgenda(userId, { estado: "pendente" }, { page: 1, pageSize: 50 });
  const itensOrdenados = [...resultado.itens].sort((a, b) => a.dataPrevista.localeCompare(b.dataPrevista));
  return {
    resumo: resultado.resumo,
    itens: mapRetornoItens(itensOrdenados),
  };
}

async function indicadoresEscopo(
  userId: number,
  dataBase: string,
  limiteDias: number,
): Promise<DebitoIndicadores | null> {
  const cadastros = cadastrosDash();
  const perm = permissoesDoUsuarioId(userId, cadastros);
  if (!temPermissao(perm, "debitos", "ler")) return null;
  const unidadesCarteira = escopoUnidades(cadastros, userId).length;
  const condominiosNoRecorte = escopoCondominios(cadastros, userId);
  return obterIndicadoresDebitos(userId, { dataBase, limiteDias, unidadesCarteira, filtros: {}, condominiosNoRecorte });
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
  input?: { dataBase?: string; limiteDias?: number },
): Promise<DashboardPayload> {
  cadastrosDashboard = await loadFullOperationalCadastros();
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
  const perfil = resolverPerfil(userId);
  const cargoNome = cargoDoUsuario(userId);
  const comum = { dataBase, limiteDias, cargoNome, meta: metaDashboard(dataBase, limiteDias) };

  if (perfil === "administradora") {
    const indicadores = await indicadoresEscopo(userId, dataBase, limiteDias);
    if (!indicadores) {
      throw new DashboardServiceError("Indicadores de inadimplência indisponíveis para este perfil.", 500);
    }
    const debitos = await debitosAbertosEscopo(userId, dataBase);
    const totalAberto = indicadores.totalAtualizado;
    const parteJuridicaPercentual = totalAberto > 0 ? (indicadores.acimaLimite / totalAberto) * 100 : null;

    return {
      perfil,
      ...comum,
      indicadores,
      fila: await resumoFilaCobranca(userId),
      operacao: await calcularOperacaoSemana(userId, hoje),
      retornos: await retornosPendentesDashboard(userId),
      rankingCondominio: (await rankingCondominios(userId, dataBase, limiteDias)).slice(0, 12),
      porGrupo: distribuicaoGrupos(debitos, totalAberto),
      porFaixa: distribuicaoFaixas(debitos, dataBase, totalAberto),
      porAdvogado: distribuicaoAdvogados(userId, debitos, dataBase, limiteDias),
      parteJuridicaPercentual,
      evolucaoMensal: evolucaoCarteiraMensal(userId, dataBase, limiteDias, cadastrosDashboard),
    };
  }

  if (perfil === "atendente") {
    const operacao = await calcularOperacaoSemana(userId, hoje);
    const atendimentosHoje = (await listarAtendimentos(userId)).filter(
      (item) => item.dataHora.slice(0, 10) === hoje,
    ).length;
    const indicadoresOperacionais = contarIndicadoresOperacionaisAtendente(userId, operacao.periodo, cadastrosDashboard);
    return {
      perfil,
      ...comum,
      fila: await resumoFilaCobranca(userId),
      atendimentosHoje,
      operacao,
      indicadoresOperacionais,
      retornos: await retornosPendentesDashboard(userId),
      indicadores: await indicadoresEscopo(userId, dataBase, limiteDias),
      graficos: await montarGraficosAtendente(userId, { dataBase, limiteDias }, cadastrosDashboard),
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
    indicadores: await indicadoresEscopo(userId, dataBase, limiteDias),
    rankingCondominio: (await rankingCondominios(userId, dataBase, limiteDias)).slice(0, 10),
    juridico: await resumoJuridico(userId),
    negociacoes: await resumoNegociacoesAdvogado(userId),
    retornos,
  };
}
