import { AtribuicaoCobranca, Cadastros, Unidade, type Atendimento, type Debito } from "@/data/catalogo";
import {
  correspondeBuscaTexto,
  debitoAbertoNaData,
  debitoEmAberto,
  diasDeAtraso,
  escopoCondominios,
  unidadesDosCondominiosNoEscopo,
  formatarMoeda,
  hojeIso,
  persistedDebtBalanceAmount,
  situacaoRetorno,
} from "@/data/catalogo";
import { situacaoOperacionalFila } from "@/lib/fila/fila-helpers";
import { atendimentoComRetornoAberto } from "@/lib/fila/fila-helpers";
import { unidadeComPropostaEmAnalise, unidadeElegivelFilaAtendimento } from "@/lib/fila/fila-helpers";
import { debitoInadimplenciaAtiva } from "@/lib/debitos/operational-situation";
import { loadCadastrosParaFila } from "@/lib/db/cadastros-scope";
import { reconciliarPalitagensDisparoEnviadosRecentes } from "@/lib/integracao-whatsapp/servico-disparo";

let ultimaReconciliacaoDisparoNaFilaEm = 0;
const INTERVALO_RECONCILIACAO_DISPARO_NA_FILA_MS = 45_000;

async function reconciliarDisparoParaFilaSeDevido() {
  const agora = Date.now();
  if (agora - ultimaReconciliacaoDisparoNaFilaEm < INTERVALO_RECONCILIACAO_DISPARO_NA_FILA_MS) {
    return;
  }
  ultimaReconciliacaoDisparoNaFilaEm = agora;
  try {
    await reconciliarPalitagensDisparoEnviadosRecentes();
  } catch (error) {
    console.warn(
      "[fila-cobranca] Falha ao reconciliar palitagens de disparo:",
      error instanceof Error ? error.message : error,
    );
  }
}
import { codigoReDoUsuario } from "@/lib/colaboradores/re";
import { permissoesDoUsuarioId } from "@/lib/permissions/access";
import { temPermissao, usuarioRestritoCarteiraVigente } from "@/lib/permissions/check";

export class FilaServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type {
  FilaCobrancaFiltros,
  FilaCobrancaItem,
  FilaCobrancaResumo,
  FilaOrdenacaoCampo,
} from "@/shared/types/fila";
import type {
  FilaCobrancaFiltros,
  FilaCobrancaItem,
  FilaCobrancaResumo,
} from "@/shared/types/fila";
import {
  propostaEmFluxoAtendimento,
  rotuloIndicadorNegociacaoFila,
} from "@/shared/lib/negociacao-fila-reflexo";
import { propostaContaComoNegociacaoCriada } from "@/shared/lib/proposta-helpers";
import {
  FILA_PAGE_SIZE_MAX_AGRUPADA,
  FILA_PAGE_SIZE_MAX_PAGINADA,
} from "@/shared/types/fila";

type FilaCadastrosIndexes = {
  debitosPorUnidade: Map<number, Debito[]>;
  atendimentosPorUnidade: Map<number, Atendimento[]>;
  propostasPorUnidade: Map<number, Cadastros["propostasNegociacao"]>;
  atribuicaoVigentePorUnidade: Map<number, AtribuicaoCobranca>;
  usuarioPorId: Map<number, Cadastros["usuarios"][number]>;
};

function buildFilaCadastrosIndexes(cadastros: Cadastros): FilaCadastrosIndexes {
  const debitosPorUnidade = new Map<number, Debito[]>();
  for (const debito of cadastros.debitos) {
    const lista = debitosPorUnidade.get(debito.unidadeId) ?? [];
    lista.push(debito);
    debitosPorUnidade.set(debito.unidadeId, lista);
  }
  const atendimentosPorUnidade = new Map<number, Atendimento[]>();
  for (const item of cadastros.atendimentos) {
    const unidadeId = Number(item.unidadeId);
    if (!Number.isFinite(unidadeId)) continue;
    const lista = atendimentosPorUnidade.get(unidadeId) ?? [];
    lista.push(item);
    atendimentosPorUnidade.set(unidadeId, lista);
  }
  for (const lista of atendimentosPorUnidade.values()) {
    lista.sort((a, b) => b.dataHora.localeCompare(a.dataHora));
  }

  const propostasPorUnidade = new Map<number, Cadastros["propostasNegociacao"]>();
  for (const proposta of cadastros.propostasNegociacao) {
    const lista = propostasPorUnidade.get(proposta.unidadeId) ?? [];
    lista.push(proposta);
    propostasPorUnidade.set(proposta.unidadeId, lista);
  }
  for (const lista of propostasPorUnidade.values()) {
    lista.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm) || b.id - a.id);
  }

  const atribuicaoVigentePorUnidade = new Map<number, AtribuicaoCobranca>();
  for (const item of cadastros.atribuicoesCobranca) {
    if (item.encerradoEm) continue;
    atribuicaoVigentePorUnidade.set(item.unidadeId, item);
  }

  const usuarioPorId = new Map<number, Cadastros["usuarios"][number]>();
  for (const usuario of cadastros.usuarios) {
    usuarioPorId.set(usuario.id, usuario);
  }

  return {
    debitosPorUnidade,
    atendimentosPorUnidade,
    propostasPorUnidade,
    atribuicaoVigentePorUnidade,
    usuarioPorId,
  };
}

function filtrosAlteramLista(filtros: FilaCobrancaFiltros | undefined): boolean {
  if (!filtros) return false;
  return Boolean(
    filtros.condominioId ||
      (filtros.situacao && filtros.situacao !== "todos") ||
      filtros.atendenteId ||
      filtros.semResponsavel ||
      filtros.codigoRe?.trim() ||
      (filtros.retorno && filtros.retorno !== "todos") ||
      filtros.recorte === "com_proposta" ||
      filtros.busca?.trim() ||
      filtros.sort,
  );
}

function usuarioVeCarteiraGeral(userId: number, cadastros: Cadastros) {
  const perm = permissoesDoUsuarioId(userId, cadastros);
  return temPermissao(perm, "usuarios", "criar");
}

function unidadeElegivelFila(cadastros: Cadastros, unidade: Unidade) {
  return unidadeElegivelFilaAtendimento(unidade, cadastros);
}

function resumoInadimplenciaUnidade(indexes: FilaCadastrosIndexes, unidadeId: number) {
  const hoje = hojeIso();
  const debitos = (indexes.debitosPorUnidade.get(unidadeId) ?? []).filter(
    (item) => debitoInadimplenciaAtiva(item) && debitoAbertoNaData(item, hoje),
  );
  if (debitos.length === 0) return { valor: null as string | null, diasMax: 0 };
  let total = 0;
  let diasMax = 0;
  for (const debito of debitos) {
    total += persistedDebtBalanceAmount(debito);
    diasMax = Math.max(diasMax, diasDeAtraso(debito.dataVencimento, hoje));
  }
  return { valor: total > 0 ? formatarMoeda(total.toFixed(2)) : null, diasMax };
}

function resumoAtendimentosUnidade(indexes: FilaCadastrosIndexes, unidadeId: number) {
  const lista = indexes.atendimentosPorUnidade.get(unidadeId) ?? [];
  let proximo: Atendimento | undefined;
  for (const registro of lista) {
    if (!atendimentoComRetornoAberto(registro)) continue;
    if (!proximo) {
      proximo = registro;
      continue;
    }
    const da = registro.dataProximaAcao || "";
    const db = proximo.dataProximaAcao || "";
    if (da.localeCompare(db) < 0) proximo = registro;
  }
  const proximoRetorno = proximo?.dataProximaAcao ?? null;
  return {
    proximoRetorno,
    proximoRetornoAtendimentoId: proximo?.id ?? null,
    retornoSituacao: proximoRetorno ? situacaoRetorno(proximoRetorno) : "",
  };
}

function maiorDataIsoFila(a: string | null | undefined, b: string | null | undefined): string | null {
  const left = a?.trim() || "";
  const right = b?.trim() || "";
  if (!left) return right || null;
  if (!right) return left;
  return left.localeCompare(right) >= 0 ? left : right;
}

function ultimoEventoNegociacaoUnidade(indexes: FilaCadastrosIndexes, unidadeId: number): string | null {
  let max: string | null = null;
  for (const proposta of indexes.propostasPorUnidade.get(unidadeId) ?? []) {
    if (!propostaContaComoNegociacaoCriada(proposta)) continue;
    max = maiorDataIsoFila(max, proposta.criadoEm);
    if (proposta.acordoConfirmadoEm?.trim()) {
      max = maiorDataIsoFila(max, proposta.acordoConfirmadoEm);
    }
  }
  return max;
}

function resumoNegociacaoIndexado(indexes: FilaCadastrosIndexes, unidadeId: number) {
  for (const proposta of indexes.propostasPorUnidade.get(unidadeId) ?? []) {
    if (!propostaContaComoNegociacaoCriada(proposta)) continue;
    if (!propostaEmFluxoAtendimento(proposta.status)) continue;
    return {
      propostaId: proposta.id,
      statusProposta: proposta.status,
      valorProposto: proposta.valorProposto,
      indicador: rotuloIndicadorNegociacaoFila(proposta.status),
    };
  }
  return null;
}

function montarItem(cadastros: Cadastros, unidade: Unidade, indexes: FilaCadastrosIndexes): FilaCobrancaItem {
  const vigente = indexes.atribuicaoVigentePorUnidade.get(unidade.id);
  const atendente = vigente ? indexes.usuarioPorId.get(vigente.atendenteId) : undefined;
  const inad = resumoInadimplenciaUnidade(indexes, unidade.id);
  const atend = resumoAtendimentosUnidade(indexes, unidade.id);
  const ultimoPalitagem = indexes.atendimentosPorUnidade.get(unidade.id)?.[0]?.dataHora ?? null;
  return {
    unidadeId: unidade.id,
    condominioId: unidade.condominioId,
    identificacao: unidade.identificacao,
    bloco: unidade.bloco,
    situacao: situacaoOperacionalFila(cadastros, unidade, Boolean(vigente)),
    codigoRe: atendente ? codigoReDoUsuario(atendente) : null,
    nomeAtendente: atendente?.nome.trim() || null,
    atendenteId: vigente?.atendenteId ?? null,
    valorInadimplencia: inad.valor,
    diasAtrasoMax: inad.diasMax,
    ultimoAtendimento: maiorDataIsoFila(ultimoPalitagem, ultimoEventoNegociacaoUnidade(indexes, unidade.id)),
    proximoRetorno: atend.proximoRetorno,
    proximoRetornoAtendimentoId: atend.proximoRetornoAtendimentoId,
    retornoSituacao: atend.retornoSituacao,
    negociacao: resumoNegociacaoIndexado(indexes, unidade.id),
  };
}

function resumoFilaFromItens(lista: FilaCobrancaItem[]): FilaCobrancaResumo {
  let semResponsavel = 0;
  let retornosHoje = 0;
  for (const item of lista) {
    if (!item.codigoRe) semResponsavel += 1;
    if (item.retornoSituacao === "hoje") retornosHoje += 1;
  }
  return {
    emCobranca: lista.length,
    semResponsavel,
    retornosHoje,
  };
}

export async function resumoFilaCobranca(userId: number, filtros?: FilaCobrancaFiltros): Promise<FilaCobrancaResumo> {
  const lista = await listarFilaCobranca(userId, filtros);
  return resumoFilaFromItens(lista);
}

/** KPIs da fila reutilizando catálogo já carregado (ex.: `GET /api/dashboard` atendente). */
export function resumoFilaCobrancaComCadastros(userId: number, cadastros: Cadastros): FilaCobrancaResumo {
  const indexes = buildFilaCadastrosIndexes(cadastros);
  const unidades = unidadesBase(cadastros, userId);
  const base = unidades.map((unidade) => montarItem(cadastros, unidade, indexes));
  const listaCarteira = aplicarFiltros(cadastros, base, undefined, userId);
  return resumoFilaFromItens(listaCarteira);
}

function limitarPageSizeFila(pageSize: number, listagemAgrupada: boolean): number {
  const max = listagemAgrupada ? FILA_PAGE_SIZE_MAX_AGRUPADA : FILA_PAGE_SIZE_MAX_PAGINADA;
  return Math.min(max, Math.max(1, pageSize));
}

export type FilaCobrancaPerfMark = Record<string, number>;

async function montarFilaCobrancaBase(
  userId: number,
  filtros?: FilaCobrancaFiltros,
  perf?: FilaCobrancaPerfMark,
) {
  const mark = (name: string, start: number) => {
    if (perf) perf[name] = performance.now() - start;
  };

  let t = performance.now();
  void reconciliarDisparoParaFilaSeDevido();
  mark("reconciliarDisparoMs", t);

  t = performance.now();
  const cadastros = await loadCadastrosParaFila(userId, perf, {
    condominioId: filtros?.condominioId,
  });
  mark("loadCadastrosMs", t);

  t = performance.now();
  const indexes = buildFilaCadastrosIndexes(cadastros);
  let unidades = unidadesBase(cadastros, userId);
  if (filtros?.condominioId) {
    unidades = unidades.filter((item) => item.condominioId === filtros.condominioId);
  }
  const base = unidades.map((unidade) => montarItem(cadastros, unidade, indexes));
  mark("montarItensMs", t);

  return { cadastros, base };
}

function unidadesBase(cadastros: Cadastros, userId: number) {
  const ids = new Set(escopoCondominios(cadastros, userId).map((item) => item.id));
  return unidadesDosCondominiosNoEscopo(cadastros, userId).filter(
    (item) => ids.has(item.condominioId) && unidadeElegivelFila(cadastros, item),
  );
}

type OpcoesAplicarFiltrosFila = {
  /** Painel operacional `/atendimentos` (GET /api/fila sem listagemAgrupada): só RE vigente do atendente. */
  filaOperacionalAtendente?: boolean;
};

function opcoesFiltroFilaApi(listagemAgrupada?: boolean): OpcoesAplicarFiltrosFila | undefined {
  if (listagemAgrupada === true) return undefined;
  return { filaOperacionalAtendente: true };
}

function aplicarFiltros(
  cadastros: Cadastros,
  itens: FilaCobrancaItem[],
  filtros: FilaCobrancaFiltros | undefined,
  userId: number,
  opcoes?: OpcoesAplicarFiltrosFila,
) {
  let lista = itens;
  const geral = usuarioVeCarteiraGeral(userId, cadastros);
  const perm = permissoesDoUsuarioId(userId, cadastros);
  if (!geral && usuarioRestritoCarteiraVigente(perm)) {
    if (opcoes?.filaOperacionalAtendente) {
      lista = lista.filter((item) => item.atendenteId === userId);
    } else {
      lista = lista.filter((item) => item.atendenteId === userId || item.atendenteId == null);
    }
  }
  if (filtros?.condominioId) lista = lista.filter((item) => item.condominioId === filtros.condominioId);
  if (filtros?.situacao && filtros.situacao !== "todos") {
    lista = lista.filter((item) => item.situacao === filtros.situacao);
  }
  if (geral && filtros?.atendenteId) {
    lista = lista.filter((item) => item.atendenteId === filtros.atendenteId);
  }
  if (geral && filtros?.semResponsavel) {
    lista = lista.filter((item) => !item.codigoRe && item.atendenteId == null);
  } else if (geral && filtros?.codigoRe?.trim()) {
    const alvo = filtros.codigoRe.trim().toUpperCase();
    const atendentesComRe = new Set<number>();
    for (const usuario of cadastros.usuarios) {
      const re = codigoReDoUsuario(usuario);
      if (re?.toUpperCase() === alvo) atendentesComRe.add(usuario.id);
    }
    lista = lista.filter(
      (item) =>
        item.codigoRe?.toUpperCase() === alvo ||
        (item.atendenteId != null && atendentesComRe.has(item.atendenteId)),
    );
  }
  if (filtros?.retorno && filtros.retorno !== "todos") {
    if (filtros.retorno === "sem") lista = lista.filter((item) => !item.proximoRetorno);
    else lista = lista.filter((item) => item.retornoSituacao === filtros.retorno);
  }
  if (filtros?.recorte === "com_proposta") {
    lista = lista.filter((item) => unidadeComPropostaEmAnalise(cadastros, item.unidadeId));
  }
  const termo = filtros?.busca?.trim();
  if (termo) {
    lista = lista.filter((item) => {
      const condominio = cadastros.condominios.find((c) => c.id === item.condominioId)?.nome ?? "";
      return correspondeBuscaTexto(termo, {
        unidade: item,
        condominio,
        extras: [item.nomeAtendente, item.codigoRe],
      });
    });
  }
  return lista;
}

function nomeCondominioItem(cadastros: Cadastros, item: FilaCobrancaItem) {
  return cadastros.condominios.find((c) => c.id === item.condominioId)?.nome ?? "";
}

function compararFila(
  cadastros: Cadastros,
  a: FilaCobrancaItem,
  b: FilaCobrancaItem,
  sort: FilaOrdenacaoCampo,
  factor: number,
) {
  switch (sort) {
    case "condominio": {
      const left = nomeCondominioItem(cadastros, a);
      const right = nomeCondominioItem(cadastros, b);
      return left.localeCompare(right, "pt-BR") * factor;
    }
    case "unidade": {
      const left = `${a.identificacao} ${a.bloco}`;
      const right = `${b.identificacao} ${b.bloco}`;
      return left.localeCompare(right, "pt-BR", { numeric: true }) * factor;
    }
    case "inadimplencia":
      return (a.diasAtrasoMax - b.diasAtrasoMax) * factor;
    case "situacao":
      return a.situacao.localeCompare(b.situacao, "pt-BR") * factor;
    case "re": {
      const left = a.codigoRe ?? "";
      const right = b.codigoRe ?? "";
      return left.localeCompare(right, "pt-BR") * factor;
    }
    case "ultimoAtendimento": {
      const left = a.ultimoAtendimento ?? "";
      const right = b.ultimoAtendimento ?? "";
      return left.localeCompare(right, "pt-BR") * factor;
    }
    case "proximoRetorno": {
      const left = a.proximoRetorno ?? "";
      const right = b.proximoRetorno ?? "";
      return left.localeCompare(right, "pt-BR") * factor;
    }
    default:
      return 0;
  }
}

function ordenarFila(cadastros: Cadastros, lista: FilaCobrancaItem[], filtros?: FilaCobrancaFiltros) {
  const sort = filtros?.sort;
  const factor = filtros?.order === "desc" ? -1 : 1;
  return [...lista].sort((a, b) => {
    if (sort) {
      const cmp = compararFila(cadastros, a, b, sort, factor);
      if (cmp !== 0) return cmp;
    }
    const cond = a.condominioId - b.condominioId;
    if (cond !== 0) return cond;
    return a.identificacao.localeCompare(b.identificacao, "pt-BR", { numeric: true });
  });
}

export async function listarFilaCobranca(userId: number, filtros?: FilaCobrancaFiltros): Promise<FilaCobrancaItem[]> {
  const { cadastros, base } = await montarFilaCobrancaBase(userId, filtros);
  return ordenarFila(cadastros, aplicarFiltros(cadastros, base, filtros, userId), filtros);
}

export async function listarFilaCobrancaPaginada(
  userId: number,
  filtros: FilaCobrancaFiltros | undefined,
  page: number,
  pageSize: number,
  opcoes?: { listagemAgrupada?: boolean },
) {
  const opcoesFiltro = opcoesFiltroFilaApi(opcoes?.listagemAgrupada);
  const { cadastros, base } = await montarFilaCobrancaBase(userId, filtros);
  const listaFiltrada = ordenarFila(
    cadastros,
    aplicarFiltros(cadastros, base, filtros, userId, opcoesFiltro),
    filtros,
  );
  const safePage = Math.max(1, page);
  const safeSize = limitarPageSizeFila(pageSize, opcoes?.listagemAgrupada === true);
  const start = (safePage - 1) * safeSize;
  return {
    itens: listaFiltrada.slice(start, start + safeSize),
    total: listaFiltrada.length,
    page: safePage,
    pageSize: safeSize,
  };
}

/** Lista paginada + KPIs sem montar a fila duas vezes (uso em GET /api/fila). */
export async function listarFilaCobrancaPaginadaComResumo(
  userId: number,
  filtros: FilaCobrancaFiltros | undefined,
  page: number,
  pageSize: number,
  opcoes?: { listagemAgrupada?: boolean; perf?: FilaCobrancaPerfMark },
) {
  const perf = opcoes?.perf;
  const mark = (name: string, start: number) => {
    if (perf) perf[name] = performance.now() - start;
  };

  let t = performance.now();
  const { cadastros, base } = await montarFilaCobrancaBase(userId, filtros, perf);
  mark("montarBaseMs", t);

  const opcoesFiltro = opcoesFiltroFilaApi(opcoes?.listagemAgrupada);

  t = performance.now();
  const listaCarteira = aplicarFiltros(cadastros, base, undefined, userId, opcoesFiltro);
  mark("resumoMs", t);

  t = performance.now();
  const filtrada = filtrosAlteramLista(filtros)
    ? aplicarFiltros(cadastros, base, filtros, userId, opcoesFiltro)
    : listaCarteira;
  const resumo = resumoFilaFromItens(
    filtros?.condominioId ? filtrada : listaCarteira,
  );
  const listaFiltrada = ordenarFila(cadastros, filtrada, filtros);
  mark("filtrarOrdenarMs", t);

  const safePage = Math.max(1, page);
  const safeSize = limitarPageSizeFila(pageSize, opcoes?.listagemAgrupada === true);
  const start = (safePage - 1) * safeSize;

  t = performance.now();
  const itens = listaFiltrada.slice(start, start + safeSize);
  mark("paginarMs", t);

  return {
    itens,
    total: listaFiltrada.length,
    page: safePage,
    pageSize: safeSize,
    resumo,
  };
}
