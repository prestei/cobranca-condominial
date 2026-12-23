import { textoPareceRelatorioContatosUnidades } from "@/lib/importacoes/contatos-unidades/detectar-layout-relatorio-pdf";
import { extrairTextoPdfContatos } from "@/lib/importacoes/contatos-unidades/extrair-texto-pdf";
import { interpretarTextoContatosUnidadesComPerfilLayout } from "@/lib/importacoes/contatos-unidades/interpretar-contatos-com-perfil-layout";
import type { MetadadosRelatorioInadimplenciaLido } from "@/lib/importacoes/entrada-arquivo";
import {
  NOTA_TECNICA_OBSERVACAO_IMPORTACAO_IA_ESTRUTURA,
  type LeituraArquivoObservacaoImportacao,
} from "@/lib/importacoes/hash-arquivo";
import { openRouterConfigured } from "@/lib/openrouter/client";
import {
  modeloOpenRouterAssistenteAtual,
  solicitarPerfilLayoutContatosUnidadesIa,
} from "@/lib/importacoes/contatos-unidades/solicitar-perfil-layout-contatos-ia";

function contarRegistrosMatriz(matriz: string[][]): number {
  if (matriz.length <= 1) return 0;
  let total = 0;
  for (let i = 1; i < matriz.length; i += 1) {
    if (matriz[i].some((celula) => celula.trim())) total += 1;
  }
  return total;
}

export type ResultadoLeituraContatosIaEstrutura = {
  matriz: string[][];
  quantidadeRegistros: number;
  metadadosRelatorio: MetadadosRelatorioInadimplenciaLido;
  leituraArquivo: LeituraArquivoObservacaoImportacao;
};

export async function tentarLeituraContatosPdfComIaEstrutura(
  buffer: Buffer,
): Promise<ResultadoLeituraContatosIaEstrutura | null> {
  if (!openRouterConfigured()) return null;

  const { texto, paginas } = await extrairTextoPdfContatos(buffer);
  if (!texto.trim() || !textoPareceRelatorioContatosUnidades(texto)) return null;

  const classificado = await solicitarPerfilLayoutContatosUnidadesIa(buffer);
  if (!classificado) return null;

  const relatorio = interpretarTextoContatosUnidadesComPerfilLayout(texto, classificado.perfil, paginas);
  const quantidadeRegistros = contarRegistrosMatriz(relatorio.matriz);
  if (quantidadeRegistros === 0) return null;

  const registradoEm = new Date().toISOString();
  const leituraArquivo: LeituraArquivoObservacaoImportacao = {
    estruturaInferidaPorIa: true,
    modelo: modeloOpenRouterAssistenteAtual(),
    registradoEm,
    notaTecnica: NOTA_TECNICA_OBSERVACAO_IMPORTACAO_IA_ESTRUTURA,
    perfilLayoutContatos: classificado.perfil,
    paginasAmostraIa: classificado.paginasAmostra,
  };

  return {
    matriz: relatorio.matriz,
    quantidadeRegistros,
    metadadosRelatorio: {
      tipo: relatorio.formato,
      condominioNome: relatorio.condominioNome,
      paginas: relatorio.paginas,
      inconsistencias: relatorio.inconsistencias,
      leituraArquivo,
    },
    leituraArquivo,
  };
}