import { textoPareceRelatorioInadimplencia } from "@/lib/importacoes/inadimplencia/detectar-layout-relatorio-pdf";
import { extrairTextoLegivelPdf } from "@/lib/importacoes/inadimplencia/extrair-texto-pdf";
import { interpretarTextoInadimplenciaComPerfilLayout } from "@/lib/importacoes/inadimplencia/interpretar-inadimplencia-com-perfil-layout";
import type { MetadadosRelatorioInadimplenciaLido } from "@/lib/importacoes/entrada-arquivo";
import {
  NOTA_TECNICA_OBSERVACAO_IMPORTACAO_IA_ESTRUTURA,
  type LeituraArquivoObservacaoImportacao,
} from "@/lib/importacoes/hash-arquivo";
import { openRouterConfigured } from "@/lib/openrouter/client";
import {
  modeloOpenRouterAssistenteAtual,
  solicitarPerfilLayoutInadimplenciaIa,
} from "@/lib/importacoes/inadimplencia/solicitar-perfil-layout-inadimplencia-ia";

function contarRegistrosMatriz(matriz: string[][]): number {
  if (matriz.length <= 1) return 0;
  let total = 0;
  for (let i = 1; i < matriz.length; i += 1) {
    if (matriz[i].some((celula) => celula.trim())) total += 1;
  }
  return total;
}

export type ResultadoLeituraInadimplenciaIaEstrutura = {
  matriz: string[][];
  quantidadeRegistros: number;
  metadadosRelatorio: MetadadosRelatorioInadimplenciaLido;
  leituraArquivo: LeituraArquivoObservacaoImportacao;
};

/**
 * Fallback quando o parser determinístico não extrai registros.
 * A IA classifica o formato nas primeiras páginas; o sistema lê o PDF inteiro com parsers fixos.
 */
export async function tentarLeituraInadimplenciaPdfComIaEstrutura(
  buffer: Buffer,
): Promise<ResultadoLeituraInadimplenciaIaEstrutura | null> {
  if (!openRouterConfigured()) return null;

  const { texto, paginas } = await extrairTextoLegivelPdf(buffer);
  if (!texto.trim() || !textoPareceRelatorioInadimplencia(texto)) return null;

  const classificado = await solicitarPerfilLayoutInadimplenciaIa(buffer);
  if (!classificado) return null;

  const relatorio = interpretarTextoInadimplenciaComPerfilLayout(texto, classificado.perfil);
  const quantidadeRegistros = contarRegistrosMatriz(relatorio.matriz);
  if (quantidadeRegistros === 0) return null;

  const registradoEm = new Date().toISOString();
  const leituraArquivo: LeituraArquivoObservacaoImportacao = {
    estruturaInferidaPorIa: true,
    modelo: modeloOpenRouterAssistenteAtual(),
    registradoEm,
    notaTecnica: NOTA_TECNICA_OBSERVACAO_IMPORTACAO_IA_ESTRUTURA,
    perfilLayout: classificado.perfil,
    paginasAmostraIa: classificado.paginasAmostra,
  };

  return {
    matriz: relatorio.matriz,
    quantidadeRegistros,
    metadadosRelatorio: {
      tipo: relatorio.formato,
      condominioNome: relatorio.condominioNome,
      paginas: paginas ?? relatorio.paginas,
      dataBase: relatorio.dataBase,
      inconsistencias: relatorio.inconsistencias,
      leituraArquivo,
    },
    leituraArquivo,
  };
}