import type { Importacao } from "@/data/catalogo";
import { escopoCondominios } from "@/data/catalogo";
import { loadCadastrosForScope } from "@/lib/db/cadastros-scope";
import { parseObservacaoImportacao } from "@/lib/importacoes/hash-arquivo";
import type { CondominioComplementoCadastroImportacao } from "@/shared/types/import-condominio-complemento-cadastro";

function cnpjCredorCompleto(cnpjCredor: string): boolean {
  return cnpjCredor.replace(/\D/g, "").length === 14;
}

function condominioPrecisaComplementoCadastro(item: {
  cidade: string;
  estado: string;
  cnpjCredor: string;
}): boolean {
  return !item.cidade.trim() || !item.estado.trim() || !cnpjCredorCompleto(item.cnpjCredor);
}

function serializarCondominioComplemento(item: {
  id: number;
  nome: string;
  administradora: string;
  cidade: string;
  estado: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  cnpjCredor: string;
}): CondominioComplementoCadastroImportacao {
  return {
    id: item.id,
    nome: item.nome,
    administradora: item.administradora,
    cidade: item.cidade,
    estado: item.estado,
    cep: item.cep,
    logradouro: item.logradouro,
    numero: item.numero,
    complemento: item.complemento,
    cnpjCredor: item.cnpjCredor,
  };
}

/**
 * Condomínios desta importação (provisionados) sem cidade/UF completos — para painel pós-gravação.
 * Não bloqueia a confirmação; só orienta o operador.
 */
export async function listarCondominiosComplementoCadastroAposImportacaoDebitos(
  userId: number,
  importacao: Importacao,
): Promise<CondominioComplementoCadastroImportacao[]> {
  const meta = parseObservacaoImportacao(importacao.observacaoInterna);
  const ids = meta.provisionamentoPrevia?.condominioIds ?? [];
  if (ids.length === 0) return [];

  const cadastros = await loadCadastrosForScope();
  const escopo = new Set(escopoCondominios(cadastros, userId).map((item) => item.id));
  const porId = new Map(cadastros.condominios.map((item) => [item.id, item]));

  const lista: CondominioComplementoCadastroImportacao[] = [];
  for (const id of ids) {
    if (!escopo.has(id)) continue;
    const item = porId.get(id);
    if (!item) continue;
    if (!condominioPrecisaComplementoCadastro(item)) continue;
    lista.push(serializarCondominioComplemento(item));
  }
  return lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
}