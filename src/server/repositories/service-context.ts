import { AtribuicaoCobranca, Cadastros } from "@/data/catalogo";
import { escopoCondominios, escopoUnidades } from "@/data/catalogo";
import { loadCadastrosForScope } from "@/lib/db/cadastros-scope";
import { findOpenAssignmentByUnit } from "@/lib/db/repositories/collection-repository";
import { findCondominiumById } from "@/lib/db/repositories/condominium-repository";
import { listLegalReferrals } from "@/lib/db/repositories/legal-repository";
import { findUnitById } from "@/lib/db/repositories/unit-repository";
import { nomesAdvogadosUsuarios } from "@/data/catalogo";
import { invalidateScopedDebtsCache } from "@/lib/db/repositories/debt-list-cache";
import { invalidateFullOperationalCadastrosCache } from "@/lib/db/cadastros-scope";

let escopoCache: { at: number; geracao: number; data: Cadastros } | null = null;
let escopoEmCarga: Promise<Cadastros> | null = null;
let geracaoEscopoCache = 0;
const ESCOPO_TTL_MS = 15_000;

async function carregarEscopoParaGeracao(geracao: number): Promise<Cadastros> {
  const data = await loadCadastrosForScope();
  if (geracao !== geracaoEscopoCache) {
    return cadastrosEscopo();
  }
  escopoCache = { at: Date.now(), geracao, data };
  return data;
}

async function cadastrosEscopo(): Promise<Cadastros> {
  const now = Date.now();
  const geracao = geracaoEscopoCache;
  if (escopoCache && escopoCache.geracao === geracao && now - escopoCache.at < ESCOPO_TTL_MS) {
    return escopoCache.data;
  }
  if (escopoEmCarga) {
    return escopoEmCarga;
  }
  const promessa = carregarEscopoParaGeracao(geracao).finally(() => {
    if (escopoEmCarga === promessa) {
      escopoEmCarga = null;
    }
  });
  escopoEmCarga = promessa;
  return promessa;
}

export function invalidateServiceContextCache() {
  geracaoEscopoCache += 1;
  escopoCache = null;
  escopoEmCarga = null;
  invalidateScopedDebtsCache();
  invalidateFullOperationalCadastrosCache();
}

/** Referências em cache (condomínios, unidades, cargos, usuários, atribuições). */
export async function getCadastrosEscopo(): Promise<Cadastros> {
  return cadastrosEscopo();
}

export async function scopeCondominiumIds(userId: number): Promise<Set<number>> {
  const cadastros = await cadastrosEscopo();
  const ids = new Set(escopoCondominios(cadastros, userId).map((item) => item.id));

  const usuario = cadastros.usuarios.find((item) => item.id === userId);
  const nomeAdvogado = usuario?.nome?.trim() ?? "";
  if (nomeAdvogado && nomesAdvogadosUsuarios(cadastros).includes(nomeAdvogado)) {
    const encaminhamentos = await listLegalReferrals();
    for (const item of encaminhamentos) {
      if (item.advogadoResponsavel.trim() === nomeAdvogado) {
        ids.add(item.condominioId);
      }
    }
  }

  return ids;
}

export async function scopeUnitIds(userId: number): Promise<Set<number>> {
  const cadastros = await cadastrosEscopo();
  const ids = new Set(escopoUnidades(cadastros, userId).map((item) => item.id));
  const idsCondominio = await scopeCondominiumIds(userId);
  for (const unidade of cadastros.unidades) {
    if (idsCondominio.has(unidade.condominioId)) {
      ids.add(unidade.id);
    }
  }
  return ids;
}

export async function scopedCondominiums(userId: number) {
  const cadastros = await cadastrosEscopo();
  return escopoCondominios(cadastros, userId);
}

export async function scopedUnits(userId: number) {
  const cadastros = await cadastrosEscopo();
  return escopoUnidades(cadastros, userId);
}

export async function openAssignmentForUnit(unitId: number): Promise<AtribuicaoCobranca | null> {
  return findOpenAssignmentByUnit(unitId);
}

export async function requireUnitInScope(userId: number, unidadeId: number, condominioId: number) {
  const unidade = await findUnitById(unidadeId);
  if (!unidade) {
    throw new Error("UNIT_NOT_FOUND");
  }
  if (unidade.condominioId !== condominioId) {
    throw new Error("UNIT_CONDO_MISMATCH");
  }
  const idsUnidade = await scopeUnitIds(userId);
  if (!idsUnidade.has(unidadeId)) {
    throw new Error("UNIT_OUT_OF_SCOPE");
  }
  const idsCondominio = await scopeCondominiumIds(userId);
  if (!idsCondominio.has(condominioId)) {
    throw new Error("CONDO_OUT_OF_SCOPE");
  }
  return unidade;
}

export async function requireCondominiumInScope(userId: number, condominioId: number) {
  const condominio = await findCondominiumById(condominioId);
  if (!condominio) {
    throw new Error("CONDO_NOT_FOUND");
  }
  const ids = await scopeCondominiumIds(userId);
  if (!ids.has(condominioId)) {
    throw new Error("CONDO_OUT_OF_SCOPE");
  }
  return condominio;
}
