import { textoPareceRelatorioInadimplencia } from "@/lib/importacoes/inadimplencia/detectar-layout-relatorio-pdf";
import { extrairTextoLegivelPdf } from "@/lib/importacoes/inadimplencia/extrair-texto-pdf";
import { interpretarTextoInadimplenciaComPerfilLayout } from "@/lib/importacoes/inadimplencia/interpretar-inadimplencia-com-perfil-layout";
import type { ResultadoInterpretacaoRelatorioInadimplencia } from "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial";
import {
  PAGINAS_AMOSTRA_IA_PADRAO,
  type PerfilLayoutInadimplenciaIa,
} from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";
import { resumirEstruturaPerfilInadimplencia } from "@/lib/importacoes/inadimplencia/resumir-estrutura-perfil-ia";
import type { ContextoFalhaLeituraDeterministicaInadimplencia } from "@/lib/importacoes/inadimplencia/contexto-falha-leitura-deterministica";
import { solicitarPerfilLayoutInadimplenciaIa } from "@/lib/importacoes/inadimplencia/solicitar-perfil-layout-inadimplencia-ia";
import { openRouterConfigured } from "@/lib/openrouter/client";

function contarRegistrosMatriz(matriz: string[][]): number {
  if (matriz.length <= 1) return 0;
  let total = 0;
  for (let i = 1; i < matriz.length; i += 1) {
    if (matriz[i].some((celula) => celula.trim())) total += 1;
  }
  return total;
}

export type ResultadoClassificacaoEstruturaInadimplenciaPdf =
  | { iaIndisponivel: true }
  | {
      iaIndisponivel?: false;
      perfil: PerfilLayoutInadimplenciaIa;
      paginasAmostraIa: number;
      resumoEstrutura: string;
      texto: string;
      paginas?: number;
      relatorio: ResultadoInterpretacaoRelatorioInadimplencia;
      quantidadeRegistros: number;
    };

/**
 * Lê as primeiras páginas do PDF, classifica estrutura com IA e reaplica o parser determinístico no texto integral.
 */
export async function classificarEstruturaInadimplenciaPdf(
  buffer: Buffer,
  paginasAmostra = PAGINAS_AMOSTRA_IA_PADRAO,
  contextoFalhaDeterministica?: ContextoFalhaLeituraDeterministicaInadimplencia,
): Promise<ResultadoClassificacaoEstruturaInadimplenciaPdf | null> {
  if (!openRouterConfigured()) return { iaIndisponivel: true };

  const { texto, paginas } = await extrairTextoLegivelPdf(buffer);
  if (!texto.trim() || !textoPareceRelatorioInadimplencia(texto)) return null;

  const classificado = await solicitarPerfilLayoutInadimplenciaIa(
    buffer,
    paginasAmostra,
    contextoFalhaDeterministica,
  );
  if (!classificado) return null;

  const relatorio = interpretarTextoInadimplenciaComPerfilLayout(texto, classificado.perfil);
  const quantidadeRegistros = contarRegistrosMatriz(relatorio.matriz);

  return {
    perfil: classificado.perfil,
    paginasAmostraIa: classificado.paginasAmostra,
    resumoEstrutura: resumirEstruturaPerfilInadimplencia(classificado.perfil),
    texto,
    paginas,
    relatorio,
    quantidadeRegistros,
  };
}