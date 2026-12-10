import type { Cadastros } from "@/data/catalogo";

type JsonRecord = Record<string, unknown>;

async function fetchJson(path: string): Promise<JsonRecord | null> {
  const response = await fetch(path, { credentials: "same-origin" });
  if (!response.ok) return null;
  const body: unknown = await response.json();
  if (!body || typeof body !== "object") return null;
  return body as JsonRecord;
}

/** Referência compartilhada (escopo): condomínios, unidades, vínculos, atribuições. */
export async function fetchReferenciasOperacionais(): Promise<Partial<Cadastros>> {
  const [condominiosRes, unidadesRes, atribuicoesRes] = await Promise.all([
    fetchJson("/api/condominios"),
    fetchJson("/api/unidades"),
    fetchJson("/api/distribuicao/atribuicoes"),
  ]);

  return {
    condominios: (condominiosRes?.condominios as Cadastros["condominios"]) ?? [],
    unidades: (unidadesRes?.unidades as Cadastros["unidades"]) ?? [],
    responsaveis: (unidadesRes?.responsaveis as Cadastros["responsaveis"]) ?? [],
    vinculos: (unidadesRes?.vinculos as Cadastros["vinculos"]) ?? [],
    atribuicoesCobranca: (atribuicoesRes?.atribuicoesCobranca as Cadastros["atribuicoesCobranca"]) ?? [],
  };
}

export type ModuloDadosOperacionais =
  | "debitos"
  | "atendimentos"
  | "negociacoes"
  | "juridico"
  | "cargos"
  | "usuarios";

export async function fetchModuloDadosOperacionais(modulo: ModuloDadosOperacionais): Promise<Partial<Cadastros>> {
  switch (modulo) {
    case "debitos": {
      const body = await fetchJson("/api/debitos");
      return { debitos: (body?.debitos as Cadastros["debitos"]) ?? [] };
    }
    case "atendimentos": {
      const body = await fetchJson("/api/atendimentos");
      return { atendimentos: (body?.atendimentos as Cadastros["atendimentos"]) ?? [] };
    }
    case "negociacoes": {
      const [propostasRes, parcelasRes, pagamentosRes] = await Promise.all([
        fetchJson("/api/propostas"),
        fetchJson("/api/parcelas-acordo"),
        fetchJson("/api/pagamentos-acordo"),
      ]);
      return {
        propostasNegociacao: (propostasRes?.propostas as Cadastros["propostasNegociacao"]) ?? [],
        parcelasAcordo: (parcelasRes?.parcelasAcordo as Cadastros["parcelasAcordo"]) ?? [],
        pagamentosAcordo: (pagamentosRes?.pagamentosAcordo as Cadastros["pagamentosAcordo"]) ?? [],
      };
    }
    case "juridico": {
      const body = await fetchJson("/api/juridico/encaminhamentos");
      return {
        encaminhamentosJuridicos: (body?.encaminhamentos as Cadastros["encaminhamentosJuridicos"]) ?? [],
        documentosJuridicos: [],
      };
    }
    case "cargos": {
      const body = await fetchJson("/api/cargos");
      return { cargos: (body?.cargos as Cadastros["cargos"]) ?? [] };
    }
    case "usuarios": {
      const body = await fetchJson("/api/usuarios");
      return { usuarios: (body?.usuarios as Cadastros["usuarios"]) ?? [] };
    }
    default:
      return {};
  }
}