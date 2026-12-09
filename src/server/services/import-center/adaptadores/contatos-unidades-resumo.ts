/** Resumo da prévia de contatos das unidades — seguro no client (sem PostgreSQL). */

import type { LinhaConferencia } from "@/lib/importacao-centro/types";
import { mesclarResumoLinhaImportacao } from "@/lib/importacao-centro/adaptadores/debitos-resumo";
import { ehDocumentoProvisorioImportacaoContato } from "@/lib/importacao-centro/normalizacao-campos";
import type { ResponsavelVinculoImportPayload } from "@/shared/types/spreadsheet-import";

export function documentoExibicaoPreviaContato(valor: string | undefined): string {
  const bruto = valor?.trim() ?? "";
  if (!bruto || ehDocumentoProvisorioImportacaoContato(bruto)) return "—";
  return bruto;
}

function celulaDadosOriginais(dados: Record<string, string>, ...chaves: string[]): string {
  for (const chave of chaves) {
    const valor = dados[chave]?.trim();
    if (valor && valor !== "—") return valor;
  }
  return "—";
}

function rotuloUnidadeDadosOriginais(dados: Record<string, string>): string {
  const unidade = celulaDadosOriginais(dados, "unidade");
  const bloco = celulaDadosOriginais(dados, "bloco");
  if (unidade === "—") return bloco !== "—" ? bloco : "—";
  if (bloco === "—") return unidade;
  const u = unidade.toLocaleLowerCase("pt-BR");
  const b = bloco.toLocaleLowerCase("pt-BR");
  if (u.startsWith(`${b}-`) || u.startsWith(`${b} `)) return unidade;
  return `${bloco} ${unidade}`;
}

/** Valores do PDF/planilha na prévia mesmo sem payload (linha com erro de vínculo/unidade). */
export function montarResumoContatoDeDadosOriginais(dados: Record<string, string>): Record<string, string> {
  const telefone = celulaDadosOriginais(dados, "telefone");
  return {
    condominio: celulaDadosOriginais(dados, "condominio", "condomínio"),
    unidade: rotuloUnidadeDadosOriginais(dados),
    responsavel: celulaDadosOriginais(dados, "nome"),
    documento: documentoExibicaoPreviaContato(celulaDadosOriginais(dados, "cpf/cnpj", "cpf cnpj")),
    tipo: celulaDadosOriginais(dados, "tipo", "tipo vinculo", "tipo vínculo"),
    telefone,
    email: celulaDadosOriginais(dados, "email", "e-mail"),
  };
}

export function enriquecerLinhasConferenciaContatosUnidades(
  linhas: LinhaConferencia<ResponsavelVinculoImportPayload>[],
): LinhaConferencia<ResponsavelVinculoImportPayload>[] {
  return linhas.map((item) => ({
    ...item,
    resumo: mesclarResumoLinhaImportacao(
      item.resumo,
      item.validacao?.dadosOriginais,
      montarResumoContatoDeDadosOriginais,
    ),
  }));
}