import {
  classificarEstruturaInadimplenciaPdf,
  type ResultadoClassificacaoEstruturaInadimplenciaPdf,
} from "@/lib/importacoes/inadimplencia/classificar-estrutura-inadimplencia-pdf";
import type { ContextoFalhaLeituraDeterministicaInadimplencia } from "@/lib/importacoes/inadimplencia/contexto-falha-leitura-deterministica";
import type { MetadadosRelatorioInadimplenciaLido } from "@/lib/importacoes/entrada-arquivo";
import {
  NOTA_TECNICA_OBSERVACAO_IMPORTACAO_IA_ESTRUTURA,
  type LeituraArquivoObservacaoImportacao,
} from "@/lib/importacoes/hash-arquivo";
import { modeloOpenRouterAssistenteAtual } from "@/lib/importacoes/inadimplencia/solicitar-perfil-layout-inadimplencia-ia";

export type ResultadoLeituraInadimplenciaIaEstrutura = {
  matriz: string[][];
  quantidadeRegistros: number;
  metadadosRelatorio: MetadadosRelatorioInadimplenciaLido;
  leituraArquivo: LeituraArquivoObservacaoImportacao;
};

export function montarLeituraInadimplenciaComEstruturaIa(
  classificado: Exclude<ResultadoClassificacaoEstruturaInadimplenciaPdf, { iaIndisponivel: true }>,
): ResultadoLeituraInadimplenciaIaEstrutura {
  const registradoEm = new Date().toISOString();
  const leituraArquivo: LeituraArquivoObservacaoImportacao = {
    estruturaInferidaPorIa: true,
    modelo: modeloOpenRouterAssistenteAtual(),
    registradoEm,
    notaTecnica: NOTA_TECNICA_OBSERVACAO_IMPORTACAO_IA_ESTRUTURA,
    perfilLayout: classificado.perfil,
    paginasAmostraIa: classificado.paginasAmostraIa,
  };
  const relatorio = classificado.relatorio;
  return {
    matriz: relatorio.matriz,
    quantidadeRegistros: classificado.quantidadeRegistros,
    metadadosRelatorio: {
      tipo: relatorio.formato,
      condominioNome: relatorio.condominioNome,
      paginas: classificado.paginas ?? relatorio.paginas,
      dataBase: relatorio.dataBase,
      inconsistencias: relatorio.inconsistencias,
      leituraArquivo,
      resumoEstruturaIa: classificado.resumoEstrutura,
    },
    leituraArquivo,
  };
}

export type DetalheFalhaLeituraPdfImportacao = {
  resumoEstruturaIa?: string;
  paginasAnalisadasIa?: number;
  iaIndisponivel?: boolean;
};

export function detalheFalhaLeituraPdfInadimplencia(
  classificado: ResultadoClassificacaoEstruturaInadimplenciaPdf | null,
): DetalheFalhaLeituraPdfImportacao {
  if (!classificado) {
    return {
      resumoEstruturaIa:
        "Não foi possível classificar a estrutura: o texto não parece relatório de inadimplência ou a IA não respondeu.",
    };
  }
  if (classificado.iaIndisponivel) {
    return {
      iaIndisponivel: true,
      resumoEstruturaIa:
        "Classificação por IA indisponível (configure OPENROUTER_API_KEY no servidor). O parser padrão não extraiu registros.",
    };
  }
  return {
    paginasAnalisadasIa: classificado.paginasAmostraIa,
    resumoEstruturaIa: `Estrutura definida pela IA nas primeiras ${classificado.paginasAmostraIa} página(s): ${classificado.resumoEstrutura} Mesmo assim, nenhum débito foi extraído — revise o arquivo ou encaminhe para suporte.`,
  };
}

/**
 * Fallback quando o parser determinístico não extrai registros.
 * A IA classifica o formato nas primeiras páginas; o sistema lê o PDF inteiro com parsers fixos.
 */
export async function tentarLeituraInadimplenciaPdfComIaEstrutura(
  buffer: Buffer,
  contextoFalhaDeterministica?: ContextoFalhaLeituraDeterministicaInadimplencia,
): Promise<ResultadoLeituraInadimplenciaIaEstrutura | null> {
  const classificado = await classificarEstruturaInadimplenciaPdf(buffer, undefined, contextoFalhaDeterministica);
  if (!classificado || classificado.iaIndisponivel || classificado.quantidadeRegistros === 0) return null;
  return montarLeituraInadimplenciaComEstruturaIa(classificado);
}