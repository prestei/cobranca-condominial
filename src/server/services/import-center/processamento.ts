import { montarPreview, pipelineConferencia } from "@/lib/importacao-centro/conferencia";
import { lerArquivoImportacao } from "@/lib/importacao-centro/leitura-arquivo";
import { aplicarMotorValidacaoImportacao } from "@/lib/importacao-centro/motor-validacao";
import type { InconsistenciaValidacao } from "@/lib/importacao-centro/motor-validacao/types";
import type { ContextoLeituraImportacao } from "@/lib/importacao-centro/contexto-leitura-importacao";
import { sincronizarLinhasConfirmacaoDebitos } from "@/lib/importacao-centro/adaptadores/debitos";
import type { ContextoImportacaoDebitos } from "@/lib/importacao-centro/adaptadores/debitos";
import type { DebitoImportRow } from "@/lib/importacoes/importar-debitos-planilha";
import type {
  AdaptadorImportacao,
  LinhaConferencia,
  LinhaParseada,
  MetaExecucaoImportacao,
  MetadadosLeituraArquivoImportacao,
  PreviewImportacaoCentral,
} from "@/lib/importacao-centro/types";

export type ModoProcessamentoImportacao = "preview" | "confirmacao";

export type OpcoesProcessamentoImportacao<TPayload, TContexto> = {
  leitura: ContextoLeituraImportacao;
  modo: ModoProcessamentoImportacao;
  userId: number;
  origem: string;
  arquivo: string;
  hashArquivo: string;
  conteudo: string;
  matrizPlanilha?: string[][];
  metadadosRelatorio?: MetadadosLeituraArquivoImportacao;
  contextoSessao?: TContexto;
  parseadas?: LinhaParseada<TPayload>[];
  linhasConferidas?: LinhaConferencia<TPayload>[];
  metaExecucao?: MetaExecucaoImportacao;
};

export type ResultadoProcessamentoImportacao<TPayload, TContexto> = {
  matriz: string[][];
  contexto: TContexto;
  parseadas: LinhaParseada<TPayload>[];
  linhasInternas: LinhaConferencia<TPayload>[];
  preview: PreviewImportacaoCentral;
  inconsistenciasArquivo: InconsistenciaValidacao[];
};

function resolverContexto<TPayload, TContexto>(
  adapter: AdaptadorImportacao<TPayload, TContexto>,
  opcoes: OpcoesProcessamentoImportacao<TPayload, TContexto>,
): TContexto {
  const preparado = adapter.prepararContexto(opcoes.userId, opcoes.leitura);
  if (adapter.aplicarMetadadosLeitura) {
    return adapter.aplicarMetadadosLeitura(preparado, {
      metadadosRelatorio: opcoes.metadadosRelatorio,
      contextoSessao: opcoes.contextoSessao,
    });
  }
  if (opcoes.modo === "confirmacao" && opcoes.contextoSessao) {
    return opcoes.contextoSessao;
  }
  return preparado;
}

/**
 * Processamento central: leitura → parse/normalização do adaptador → validação → duplicidades → conferência.
 * Não persiste linhas importadas. A gravação ocorre só em `persistencia.ts` após aprovação.
 */
export async function processarArquivoImportacao<TPayload, TContexto>(
  adapter: AdaptadorImportacao<TPayload, TContexto>,
  opcoes: OpcoesProcessamentoImportacao<TPayload, TContexto>,
): Promise<ResultadoProcessamentoImportacao<TPayload, TContexto>> {
  const matriz = lerArquivoImportacao(opcoes.conteudo, opcoes.matrizPlanilha);
  await adapter.antesDeInterpretar?.(matriz, {
    userId: opcoes.userId,
    origem: opcoes.origem,
    execucao: opcoes.metaExecucao,
    modo: opcoes.modo,
    leitura: opcoes.leitura,
  });

  const contexto = resolverContexto(adapter, opcoes);

  let parseadasSessao = opcoes.parseadas;
  let linhasSessao = opcoes.linhasConferidas;
  if (
    opcoes.modo === "confirmacao" &&
    opcoes.contextoSessao &&
    parseadasSessao &&
    adapter.modulo === "debitos"
  ) {
    const sincronizado = sincronizarLinhasConfirmacaoDebitos(
      parseadasSessao as LinhaParseada<DebitoImportRow>[],
      linhasSessao as LinhaConferencia<DebitoImportRow>[] | undefined,
      contexto as ContextoImportacaoDebitos,
      opcoes.contextoSessao as ContextoImportacaoDebitos,
    );
    parseadasSessao = sincronizado.parseadas;
    linhasSessao = sincronizado.linhas;
  }

  const interpretadas = parseadasSessao ?? adapter.interpretarMatriz(matriz, contexto);
  const resultadoMotor = aplicarMotorValidacaoImportacao(interpretadas, {
    modulo: adapter.modulo,
    matriz,
    contexto,
  });
  const extras = adapter.inconsistenciasArquivo?.(contexto) ?? [];
  if (extras.length > 0) {
    resultadoMotor.inconsistenciasArquivo.push(...extras);
  }

  const validadas = resultadoMotor.linhas;
  let linhasInternas = linhasSessao ?? pipelineConferencia(validadas, adapter, contexto);
  if (!linhasSessao && adapter.aposConferencia) {
    linhasInternas = adapter.aposConferencia(linhasInternas, contexto);
  }

  const formato = adapter.formatoEfetivo?.(contexto) ?? adapter.formato;
  const adapterPreview = formato === adapter.formato ? adapter : { ...adapter, formato };

  const preview = montarPreview({
    hashArquivo: opcoes.hashArquivo,
    origem: opcoes.origem,
    arquivo: opcoes.arquivo,
    adapter: adapterPreview,
    contexto,
    leitura: opcoes.leitura,
    linhas: linhasInternas,
    inconsistenciasArquivo: resultadoMotor.inconsistenciasArquivo,
  });

  return {
    matriz,
    contexto,
    parseadas: validadas,
    linhasInternas,
    preview,
    inconsistenciasArquivo: resultadoMotor.inconsistenciasArquivo,
  };
}
