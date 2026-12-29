import { agoraIso, escopoCondominios, escopoUnidades, unidadeNaFilaCobrancaAtiva, type AtribuicaoCobranca, type Cadastros, type Unidade } from "@/data/catalogo";
import { loadFullOperationalCadastros } from "@/lib/db/cadastros-scope";
import { getRequestCatalog, mutateRequestCatalog, runWithCatalogAsync, tryGetRequestCatalog } from "@/lib/db/request-catalog";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import {
  nextCollectionAssignmentId,
  updateCollectionAssignment,
  createCollectionAssignment,
} from "@/lib/db/repositories/collection-repository";
import { invalidateServiceContextCache } from "@/lib/db/service-context";
import { codigoReDoUsuario, listarAtendentesComRe, usuarioEhAtendente } from "@/lib/colaboradores/re";
import { emitirNotificacoesCobrancaAtribuida } from "@/lib/notificacoes/service";
import { temPermissao } from "@/lib/permissions/check";
import { resolverPermissoesUsuario } from "@/lib/permissions/access";
import { permissoesDoUsuarioId } from "@/lib/permissions/access";

export class DistribuicaoServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detalhes?: string[],
  ) {
    super(message);
  }
}

export type { CarteiraReResumo, HistoricoAtribuicaoItem } from "@/shared/types/distribuicao";

export type DistribuirInput = {
  unidadeIds: number[];
  codigoRe: string;
  motivo?: string;
};

export type DistribuirResultado = {
  atribuidas: number;
  ignoradasMesmoResponsavel: number;
  atribuicoes: AtribuicaoCobranca[];
};

let cadastrosMemoria: Cadastros | null = null;

/**
 * Carrega o catálogo operacional e executa o fluxo dentro de `runWithCatalog`,
 * para helpers que ainda leem via `getCadastros()` (ex.: listarAtendentesComRe).
 */
async function withDistribuicaoCatalog<T>(fn: () => Promise<T>): Promise<T> {
  const carregado = await loadFullOperationalCadastros();
  return runWithCatalogAsync(carregado, async () => {
    cadastrosMemoria = getRequestCatalog();
    return fn();
  });
}

function cadastrosAtual(): Cadastros {
  if (!cadastrosMemoria) {
    throw new DistribuicaoServiceError("Catálogo operacional não carregado.", 503);
  }
  return cadastrosMemoria;
}

function sincronizarAtribuicoesMemoria(atribuicoesCobranca: AtribuicaoCobranca[]) {
  const next = { ...cadastrosAtual(), atribuicoesCobranca };
  cadastrosMemoria = next;
  try {
    mutateRequestCatalog(() => next);
  } catch {
    // Fora de ALS (testes sem request catalog): memória local basta.
  }
}


export function podeGerenciarDistribuicao(userId: number, cadastros?: Cadastros) {
  const base = cadastros ?? cadastrosMemoria ?? tryGetRequestCatalog();
  if (!base) return false;
  const perm = permissoesDoUsuarioId(userId, base);
  return temPermissao(perm, "usuarios", "criar");
}

/** Checagem de permissão fora do catálogo em memória (rotas API). */
export async function podeGerenciarDistribuicaoAsync(userId: number): Promise<boolean> {
  const perm = await resolverPermissoesUsuario(userId);
  return temPermissao(perm, "usuarios", "criar");
}

async function assertGerenciaDistribuicao(userId: number) {
  // Só o catálogo do escopo da requisição (ALS); `cadastrosMemoria` pode ficar de execuções anteriores.
  const requestCatalog = tryGetRequestCatalog();
  const permitido = requestCatalog
    ? podeGerenciarDistribuicao(userId, requestCatalog)
    : await podeGerenciarDistribuicaoAsync(userId);
  if (!permitido) {
    throw new DistribuicaoServiceError("Sem permissão para distribuir ou redistribuir cobranças.", 403);
  }
}

function idsCondominioNoEscopo(userId: number): Set<number> {
  return new Set(escopoCondominios(cadastrosAtual(), userId).map((item) => item.id));
}

function unidadeNoEscopo(userId: number, unidade: Unidade) {
  const ids = idsCondominioNoEscopo(userId);
  if (!ids.has(unidade.condominioId)) {
    throw new DistribuicaoServiceError("Unidade fora do seu escopo de acesso.", 403);
  }
}

function unidadeElegivelDistribuicao(unidade: Unidade) {
  if (unidade.status === "Inativa") return false;
  return unidadeNaFilaCobrancaAtiva(unidade);
}

function atribuicaoVigente(unidadeId: number): AtribuicaoCobranca | undefined {
  return cadastrosAtual().atribuicoesCobranca.find((item) => item.unidadeId === unidadeId && !item.encerradoEm);
}

function normalizarRe(codigoRe: string) {
  return codigoRe.trim().toUpperCase();
}

function resolverAtendentePorRe(codigoRe: string) {
  const alvo = normalizarRe(codigoRe);
  if (!alvo) {
    throw new DistribuicaoServiceError("Informe o RE do negociador.", 400);
  }
  const usuario = cadastrosAtual().usuarios.find(
    (item) => codigoReDoUsuario(item)?.toUpperCase() === alvo,
  );
  if (!usuario || !usuarioEhAtendente(usuario, cadastrosAtual())) {
    throw new DistribuicaoServiceError("RE não encontrado ou colaborador não é negociador.", 404);
  }
  return usuario;
}

function rotuloReUsuarioId(userId: number | null | undefined) {
  if (!userId) return null;
  const usuario = cadastrosAtual().usuarios.find((item) => item.id === userId);
  return usuario ? codigoReDoUsuario(usuario) : null;
}

function montarHistoricoItem(registro: AtribuicaoCobranca): HistoricoAtribuicaoItem {
  const cadastros = cadastrosAtual();
  const unidade = cadastros.unidades.find((item) => item.id === registro.unidadeId);
  const condominio = unidade ? cadastros.condominios.find((item) => item.id === unidade.condominioId) : undefined;
  return {
    id: registro.id,
    unidadeId: registro.unidadeId,
    identificacaoUnidade: unidade?.identificacao ?? "—",
    condominioNome: condominio?.nome ?? "—",
    codigoReAtual: rotuloReUsuarioId(registro.atendenteId) ?? "—",
    codigoReAnterior: rotuloReUsuarioId(registro.anteriorAtendenteId),
    codigoReAutor: rotuloReUsuarioId(registro.atribuidoPorId),
    atribuidoEm: registro.atribuidoEm,
    encerradoEm: registro.encerradoEm,
    motivo: registro.motivo,
  };
}

export async function listarCarteiraPorRe(userId: number): Promise<CarteiraReResumo[]> {
  return withDistribuicaoCatalog(async () => {
    await assertGerenciaDistribuicao(userId);
    const idsEscopo = new Set(escopoUnidades(cadastrosAtual(), userId).map((item) => item.id));
    const contagem = new Map<number, number>();

    for (const registro of cadastrosAtual().atribuicoesCobranca) {
      if (registro.encerradoEm) continue;
      if (!idsEscopo.has(registro.unidadeId)) continue;
      const unidade = cadastrosAtual().unidades.find((item) => item.id === registro.unidadeId);
      if (!unidade || !unidadeElegivelDistribuicao(unidade)) continue;
      contagem.set(registro.atendenteId, (contagem.get(registro.atendenteId) ?? 0) + 1);
    }

    return listarAtendentesComRe(cadastrosAtual()).map((atendente) => ({
      atendenteId: atendente.id,
      codigoRe: atendente.codigoRe,
      totalUnidades: contagem.get(atendente.id) ?? 0,
    }));
  });
}

export async function listarHistoricoAtribuicoes(
  userId: number,
  opcoes?: { unidadeId?: number; limit?: number },
): Promise<HistoricoAtribuicaoItem[]> {
  return withDistribuicaoCatalog(async () => {
    await assertGerenciaDistribuicao(userId);
    const idsEscopo = new Set(escopoUnidades(cadastrosAtual(), userId).map((item) => item.id));
    const limit = Math.min(200, Math.max(1, opcoes?.limit ?? 50));

    let lista = cadastrosAtual().atribuicoesCobranca.filter((item) => idsEscopo.has(item.unidadeId));
    if (opcoes?.unidadeId) {
      lista = lista.filter((item) => item.unidadeId === opcoes.unidadeId);
    }
    return lista
      .sort((a, b) => b.atribuidoEm.localeCompare(a.atribuidoEm))
      .slice(0, limit)
      .map(montarHistoricoItem);
  });
}

export async function distribuirUnidades(
  userId: number,
  input: DistribuirInput,
  meta?: { ip?: string; userAgent?: string },
): Promise<DistribuirResultado> {
  return withDistribuicaoCatalog(async () => {
  await assertGerenciaDistribuicao(userId);

  const ids = [...new Set(input.unidadeIds.filter((id) => Number.isFinite(id) && id > 0))];
  if (ids.length === 0) {
    throw new DistribuicaoServiceError("Selecione ao menos uma cobrança (unidade).", 400);
  }

  const atendente = resolverAtendentePorRe(input.codigoRe);
  const motivo = (input.motivo ?? "").trim();
  const erros: string[] = [];
  const plano: Array<{ unidadeId: number; vigente: AtribuicaoCobranca | undefined }> = [];
  for (const unidadeId of ids) {
    const unidade = cadastrosAtual().unidades.find((item) => item.id === unidadeId);
    if (!unidade) {
      erros.push(`Unidade ${unidadeId} não encontrada.`);
      continue;
    }
    try {
      unidadeNoEscopo(userId, unidade);
    } catch {
      erros.push(`Unidade ${unidade.identificacao} fora do escopo.`);
      continue;
    }
    if (!unidadeElegivelDistribuicao(unidade)) {
      erros.push(`Unidade ${unidade.identificacao} não está em cobrança ativa.`);
      continue;
    }
    plano.push({ unidadeId, vigente: atribuicaoVigente(unidadeId) });
  }

  if (erros.length > 0) {
    throw new DistribuicaoServiceError("Não foi possível distribuir todas as cobranças selecionadas.", 400, erros);
  }

  const agora = agoraIso();
  let ignoradasMesmoResponsavel = 0;
  const novosRegistros: AtribuicaoCobranca[] = [];
  const cadastros = cadastrosAtual();
  let nextId = await nextCollectionAssignmentId();

  const atualizados = [...cadastros.atribuicoesCobranca];

  for (const item of plano) {
    if (item.vigente?.atendenteId === atendente.id) {
      ignoradasMesmoResponsavel += 1;
      continue;
    }

    if (item.vigente) {
      const idx = atualizados.findIndex((reg) => reg.id === item.vigente!.id);
      if (idx >= 0) {
        atualizados[idx] = { ...atualizados[idx], encerradoEm: agora, motivo: motivo || atualizados[idx].motivo };
      }
    }

    const novo: AtribuicaoCobranca = {
      id: nextId,
      unidadeId: item.unidadeId,
      atendenteId: atendente.id,
      atribuidoPorId: userId,
      atribuidoEm: agora,
      encerradoEm: null,
      motivo,
      anteriorAtendenteId: item.vigente?.atendenteId ?? null,
    };
    nextId += 1;
    atualizados.push(novo);
    novosRegistros.push(novo);

    if (item.vigente) {
      const fechado = atualizados.find((reg) => reg.id === item.vigente!.id);
      if (fechado) await updateCollectionAssignment(fechado);
    }
    await createCollectionAssignment(novo);
    await writeAuditLog({
      entity: "collection_assignment",
      recordId: String(novo.id),
      action: item.vigente ? "UPDATE" : "INSERT",
      previousData: item.vigente ? rotuloReUsuarioId(item.vigente.atendenteId) ?? "" : "",
      newData: codigoReDoUsuario(atendente) ?? "",
      changedFields: "atendente_id, anterior_atendente_id, motivo",
      userId,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });
  }

  if (novosRegistros.length === 0 && ignoradasMesmoResponsavel === ids.length) {
    return { atribuidas: 0, ignoradasMesmoResponsavel, atribuicoes: [] };
  }

  sincronizarAtribuicoesMemoria(atualizados);
  invalidateServiceContextCache();

  await emitirNotificacoesCobrancaAtribuida(novosRegistros);

  return {
    atribuidas: novosRegistros.length,
    ignoradasMesmoResponsavel,
    atribuicoes: novosRegistros,
  };
  });
}
