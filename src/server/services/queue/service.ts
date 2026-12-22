import { AtribuicaoCobranca, Cadastros, Unidade } from "@/data/catalogo";
import {
  correspondeBuscaTexto,
  debitoAbertoNaData,
  debitoEmAberto,
  diasDeAtraso,
  escopoCondominios,
  escopoUnidades,
  formatarMoeda,
  hojeIso,
  persistedDebtBalanceAmount,
  situacaoRetorno,
} from "@/data/catalogo";
import { situacaoOperacionalFila } from "@/lib/fila/fila-helpers";
import { consolidarUltimoAtendimentoUnidade, resumoNegociacaoFilaUnidade } from "@/shared/lib/negociacao-fila-reflexo";
import { atendimentoComRetornoAberto } from "@/lib/fila/fila-helpers";
import { unidadeElegivelFilaAtendimento } from "@/lib/fila/fila-helpers";
import { debitoInadimplenciaAtiva } from "@/lib/debitos/operational-situation";
import { loadFullOperationalCadastros } from "@/lib/db/cadastros-scope";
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
import type { FilaCobrancaFiltros, FilaCobrancaItem } from "@/shared/types/fila";

function usuarioVeCarteiraGeral(userId: number, cadastros: Cadastros) {
  const perm = permissoesDoUsuarioId(userId, cadastros);
  return temPermissao(perm, "usuarios", "criar");
}

function atribuicaoVigente(cadastros: Cadastros, unidadeId: number): AtribuicaoCobranca | undefined {
  return cadastros.atribuicoesCobranca.find((item) => item.unidadeId === unidadeId && !item.encerradoEm);
}

function unidadeElegivelFila(cadastros: Cadastros, unidade: Unidade) {
  return unidadeElegivelFilaAtendimento(unidade, cadastros);
}

function resumoInadimplenciaUnidade(cadastros: Cadastros, unidadeId: number) {
  const hoje = hojeIso();
  const debitos = cadastros.debitos.filter(
    (item) =>
      item.unidadeId === unidadeId &&
      debitoInadimplenciaAtiva(item) &&
      debitoAbertoNaData(item, hoje),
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

function resumoAtendimentosUnidade(cadastros: Cadastros, unidadeId: number) {
  const lista = cadastros.atendimentos
    .filter((item) => Number(item.unidadeId) === unidadeId)
    .sort((a, b) => b.dataHora.localeCompare(a.dataHora));
  const ultimo = lista[0]?.dataHora ?? null;
  const pendentesRetorno = lista.filter(atendimentoComRetornoAberto).sort((a, b) => {
    const da = a.dataProximaAcao || "";
    const db = b.dataProximaAcao || "";
    return da.localeCompare(db);
  });
  const proximo = pendentesRetorno[0];
  const proximoRetorno = proximo?.dataProximaAcao ?? null;
  return {
    ultimoAtendimento: consolidarUltimoAtendimentoUnidade(cadastros, unidadeId, ultimo),
    proximoRetorno,
    proximoRetornoAtendimentoId: proximo?.id ?? null,
    retornoSituacao: proximoRetorno ? situacaoRetorno(proximoRetorno) : "",
  };
}

function montarItem(cadastros: Cadastros, unidade: Unidade): FilaCobrancaItem {
  const vigente = atribuicaoVigente(cadastros, unidade.id);
  const atendente = vigente ? cadastros.usuarios.find((item) => item.id === vigente.atendenteId) : undefined;
  const inad = resumoInadimplenciaUnidade(cadastros, unidade.id);
  const atend = resumoAtendimentosUnidade(cadastros, unidade.id);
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
    ultimoAtendimento: atend.ultimoAtendimento,
    proximoRetorno: atend.proximoRetorno,
    proximoRetornoAtendimentoId: atend.proximoRetornoAtendimentoId,
    retornoSituacao: atend.retornoSituacao,
    negociacao: resumoNegociacaoFilaUnidade(cadastros, unidade.id),
  };
}

export async function resumoFilaCobranca(userId: number, filtros?: FilaCobrancaFiltros): Promise<FilaCobrancaResumo> {
  const lista = await listarFilaCobranca(userId, filtros);
  return {
    emCobranca: lista.length,
    semResponsavel: lista.filter((item) => !item.codigoRe).length,
    retornosHoje: lista.filter((item) => item.retornoSituacao === "hoje").length,
  };
}

function unidadesBase(cadastros: Cadastros, userId: number) {
  const ids = new Set(escopoCondominios(cadastros, userId).map((item) => item.id));
  return escopoUnidades(cadastros, userId).filter(
    (item) => ids.has(item.condominioId) && unidadeElegivelFila(cadastros, item),
  );
}

function aplicarFiltros(
  cadastros: Cadastros,
  itens: FilaCobrancaItem[],
  filtros: FilaCobrancaFiltros | undefined,
  userId: number,
) {
  let lista = itens;
  const geral = usuarioVeCarteiraGeral(userId, cadastros);
  const perm = permissoesDoUsuarioId(userId, cadastros);
  if (!geral && usuarioRestritoCarteiraVigente(perm)) {
    lista = lista.filter((item) => item.atendenteId === userId);
  }
  if (filtros?.condominioId) lista = lista.filter((item) => item.condominioId === filtros.condominioId);
  if (filtros?.situacao && filtros.situacao !== "todos") {
    lista = lista.filter((item) => item.situacao === filtros.situacao);
  }
  if (geral && filtros?.atendenteId) {
    lista = lista.filter((item) => item.atendenteId === filtros.atendenteId);
  }
  if (geral && filtros?.semResponsavel) {
    lista = lista.filter((item) => !item.codigoRe);
  } else if (geral && filtros?.codigoRe?.trim()) {
    const alvo = filtros.codigoRe.trim().toUpperCase();
    lista = lista.filter((item) => item.codigoRe?.toUpperCase() === alvo);
  }
  if (filtros?.retorno && filtros.retorno !== "todos") {
    if (filtros.retorno === "sem") lista = lista.filter((item) => !item.proximoRetorno);
    else lista = lista.filter((item) => item.retornoSituacao === filtros.retorno);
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
  await reconciliarDisparoParaFilaSeDevido();
  const cadastros = await loadFullOperationalCadastros();
  const unidades = unidadesBase(cadastros, userId);
  const base = unidades.map((u) => montarItem(cadastros, u));
  return ordenarFila(cadastros, aplicarFiltros(cadastros, base, filtros, userId), filtros);
}

export async function listarFilaCobrancaPaginada(
  userId: number,
  filtros: FilaCobrancaFiltros | undefined,
  page: number,
  pageSize: number,
) {
  const todos = await listarFilaCobranca(userId, filtros);
  const safePage = Math.max(1, page);
  const safeSize = Math.min(10_000, Math.max(1, pageSize));
  const start = (safePage - 1) * safeSize;
  return { itens: todos.slice(start, start + safeSize), total: todos.length, page: safePage, pageSize: safeSize };
}
