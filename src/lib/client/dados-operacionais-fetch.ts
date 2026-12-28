import type { Cadastros } from "@/data/catalogo";
import type { PermissoesCargo } from "@/lib/permissions/modulos";
import type { SessionUser } from "@/lib/auth/types";
import { mesclarIdentidadeSessaoNoCadastros } from "@/lib/client/cadastros-identidade-sessao";

export type ReferenciasOperacionaisSessao = {
  user: SessionUser;
  permissoes: PermissoesCargo | null;
};

type JsonRecord = Record<string, unknown>;

async function fetchJson(path: string): Promise<JsonRecord | null> {
  const response = await fetch(path, { credentials: "same-origin" });
  if (!response.ok) return null;
  const body: unknown = await response.json();
  if (!body || typeof body !== "object") return null;
  return body as JsonRecord;
}

/** Referência compartilhada (escopo): condomínios, unidades, vínculos, atribuições. */
export async function fetchReferenciasOperacionais(
  sessaoPrecarregada?: ReferenciasOperacionaisSessao | null,
): Promise<Partial<Cadastros>> {
  const [condominiosRes, unidadesRes, atribuicoesRes, sessaoRes] = await Promise.all([
    fetchJson("/api/condominios"),
    fetchJson("/api/unidades"),
    fetchJson("/api/distribuicao/atribuicoes"),
    sessaoPrecarregada
      ? Promise.resolve({
          user: sessaoPrecarregada.user,
          permissoes: sessaoPrecarregada.permissoes,
        })
      : fetchJson("/api/auth/session"),
  ]);

  const parcial: Cadastros = {
    condominios: (condominiosRes?.condominios as Cadastros["condominios"]) ?? [],
    unidades: (unidadesRes?.unidades as Cadastros["unidades"]) ?? [],
    responsaveis: (unidadesRes?.responsaveis as Cadastros["responsaveis"]) ?? [],
    vinculos: (unidadesRes?.vinculos as Cadastros["vinculos"]) ?? [],
    atribuicoesCobranca: (atribuicoesRes?.atribuicoesCobranca as Cadastros["atribuicoesCobranca"]) ?? [],
    cargos: [],
    usuarios: [],
    debitos: [],
    atendimentos: [],
    propostasNegociacao: [],
    parcelasAcordo: [],
    pagamentosAcordo: [],
    encaminhamentosJuridicos: [],
    documentosJuridicos: [],
    importacoes: [],
    auditoria: [],
    notificacoesInternas: [],
    notificacaoFalhas: [],
  };

  const userRaw = sessaoRes?.user;
  const permissoes = (sessaoRes?.permissoes as PermissoesCargo | null | undefined) ?? null;
  const sessao =
    userRaw &&
    typeof userRaw === "object" &&
    typeof (userRaw as { userId?: unknown }).userId === "number" &&
    typeof (userRaw as { cargoId?: unknown }).cargoId === "number" &&
    typeof (userRaw as { nome?: unknown }).nome === "string"
      ? {
          userId: (userRaw as { userId: number }).userId,
          cargoId: (userRaw as { cargoId: number }).cargoId,
          nome: (userRaw as { nome: string }).nome,
          email:
            typeof (userRaw as { email?: unknown }).email === "string"
              ? (userRaw as { email: string }).email
              : undefined,
        }
      : null;

  const comIdentidade = mesclarIdentidadeSessaoNoCadastros(parcial, sessao, permissoes);
  const { usuarios, cargos, ...resto } = comIdentidade;
  return { ...resto, usuarios, cargos };
}

export type ModuloDadosOperacionais =
  | "debitos"
  | "atendimentos"
  | "negociacoes"
  | "juridico"
  | "cargos"
  | "usuarios";

export async function fetchModuloDadosOperacionais(
  modulo: ModuloDadosOperacionais,
): Promise<Partial<Cadastros> | null> {
  switch (modulo) {
    case "debitos": {
      const body = await fetchJson("/api/debitos");
      if (!body) return null;
      return { debitos: (body.debitos as Cadastros["debitos"]) ?? [] };
    }
    case "atendimentos": {
      const body = await fetchJson("/api/atendimentos");
      if (!body) return null;
      return { atendimentos: (body.atendimentos as Cadastros["atendimentos"]) ?? [] };
    }
    case "negociacoes": {
      const [propostasRes, parcelasRes, pagamentosRes] = await Promise.all([
        fetchJson("/api/propostas"),
        fetchJson("/api/parcelas-acordo"),
        fetchJson("/api/pagamentos-acordo"),
      ]);
      if (!propostasRes && !parcelasRes && !pagamentosRes) return null;
      return {
        propostasNegociacao: (propostasRes?.propostas as Cadastros["propostasNegociacao"]) ?? [],
        parcelasAcordo: (parcelasRes?.parcelasAcordo as Cadastros["parcelasAcordo"]) ?? [],
        pagamentosAcordo: (pagamentosRes?.pagamentosAcordo as Cadastros["pagamentosAcordo"]) ?? [],
      };
    }
    case "juridico": {
      const body = await fetchJson("/api/juridico/encaminhamentos");
      if (!body) return null;
      return {
        encaminhamentosJuridicos: (body.encaminhamentos as Cadastros["encaminhamentosJuridicos"]) ?? [],
        documentosJuridicos: [],
      };
    }
    case "cargos": {
      const body = await fetchJson("/api/cargos");
      if (!body) return null;
      return { cargos: (body.cargos as Cadastros["cargos"]) ?? [] };
    }
    case "usuarios": {
      const body = await fetchJson("/api/usuarios");
      if (!body) return null;
      return { usuarios: (body.usuarios as Cadastros["usuarios"]) ?? [] };
    }
    default:
      return {};
  }
}

/** Débitos de um condomínio — usado na inadimplência para não baixar a carteira inteira de uma vez. */
export async function fetchDebitosPorCondominio(
  condominioId: number,
): Promise<Partial<Cadastros> | null> {
  if (!Number.isFinite(condominioId) || condominioId <= 0) return { debitos: [] };
  const body = await fetchJson(`/api/debitos?condominioId=${condominioId}`);
  if (!body) return null;
  return { debitos: (body.debitos as Cadastros["debitos"]) ?? [] };
}

/** Palitagens e propostas de um condomínio — painel de atendimento do atendente. */
export async function fetchDadosAtendimentoPorCondominio(
  condominioId: number,
): Promise<Partial<Cadastros> | null> {
  if (!Number.isFinite(condominioId) || condominioId <= 0) {
    return { atendimentos: [], propostasNegociacao: [] };
  }
  const query = `condominioId=${condominioId}`;
  const [atendimentosRes, propostasRes] = await Promise.all([
    fetchJson(`/api/atendimentos?${query}`),
    fetchJson(`/api/propostas?${query}`),
  ]);
  if (!atendimentosRes && !propostasRes) return null;
  return {
    atendimentos: (atendimentosRes?.atendimentos as Cadastros["atendimentos"]) ?? [],
    propostasNegociacao: (propostasRes?.propostas as Cadastros["propostasNegociacao"]) ?? [],
  };
}