import { agoraIso } from "@/data/catalogo";
import { criarContextoLeituraImportacao } from "@/lib/importacao-centro/contexto-leitura-importacao";
import { validarAprovacao } from "@/lib/importacao-centro/aprovacao";
import {
  anexarAcaoConfirmacao,
  aplicarDataBaseNaImportacao,
} from "@/lib/importacao-centro/historico-auditoria";
import {
  montarResumoInconsistencias,
  resultadoFinanceiroDeResumo,
} from "@/lib/importacao-centro/situacao-importacao";
import { obterProcessoArquivoTemporario } from "@/lib/importacoes/armazenamento-temporario";
import { executarPersistenciaAprovada } from "@/lib/importacao-centro/persistencia";
import { processarArquivoImportacao } from "@/lib/importacao-centro/processamento";
import { comBloqueioConfirmacaoImportacao } from "@/lib/importacao-centro/transacao-confirmacao";
import {
  ImportacaoCentroError,
  type AdaptadorImportacao,
  type DadosAprovacaoImportacao,
  type EntradaConfirmacaoImportacao,
  type MetaExecucaoImportacao,
  type PreviewImportacaoCentral,
  type ResultadoConfirmacaoCentral,
} from "@/lib/importacao-centro/types";
import type { RegistroHistoricoCorrecaoPrevia } from "@/lib/importacao-centro/correcao-previa/types";
import type { EntradaImportacaoResolvida } from "@/lib/importacoes/entrada-arquivo";
import { mergeObservacaoImportacao, parseObservacaoImportacao, serializarObservacaoImportacao } from "@/lib/importacoes/hash-arquivo";
import type { LinhaConferencia, LinhaParseada } from "@/lib/importacao-centro/types";
import { registrarErroSistema } from "@/server/lib/log-sistema";

function arquivoPadrao(nome: string, fallback: string): string {
  const trimmed = nome.trim();
  return trimmed || fallback;
}

function iniciadoEmDoEnvio(userId: number, processoId?: string): string | undefined {
  const id = processoId?.trim();
  if (!id) return undefined;
  const processo = obterProcessoArquivoTemporario(id, userId);
  if (!processo) return undefined;
  return new Date(processo.criadoEm).toISOString();
}

function previewSemRegistrosNovosAposConferencia(preview: PreviewImportacaoCentral): boolean {
  const gravados =
    preview.resumoAprovacao?.seraoGravados ?? preview.contadores.novos + preview.contadores.atualizacoes;
  return gravados <= 0;
}

function resultadoIdempotente(
  preview: PreviewImportacaoCentral,
  importacao: NonNullable<ResultadoConfirmacaoCentral["importacao"]>,
): ResultadoConfirmacaoCentral {
  return {
    importacao,
    contadores: {
      ...preview.contadores,
      novos: 0,
      atualizacoes: 0,
      duplicados:
        preview.contadores.novos + preview.contadores.atualizacoes + preview.contadores.duplicados,
    },
    idempotente: true,
  };
}

/**
 * Confirmação: revalida arquivo, persiste via Prisma (escopo do adaptador) — sem catálogo em memória global.
 */
export type OverridesConfirmacaoPrevia<TPayload, TContexto> = {
  linhasConferidas?: LinhaConferencia<TPayload>[];
  parseadas?: LinhaParseada<TPayload>[];
  contexto?: TContexto;
  historicoCorrecoes?: RegistroHistoricoCorrecaoPrevia[];
};

export async function executarConfirmacaoImportacaoTransacional<TPayload, TContexto>(
  adapter: AdaptadorImportacao<TPayload, TContexto>,
  userId: number,
  input: EntradaConfirmacaoImportacao,
  entrada: EntradaImportacaoResolvida,
  meta?: MetaExecucaoImportacao,
  overrides?: OverridesConfirmacaoPrevia<TPayload, TContexto>,
): Promise<ResultadoConfirmacaoCentral> {
  const origem = entrada.origem.trim();
  const hashArquivo = entrada.hashArquivo;
  const arquivo = arquivoPadrao(entrada.arquivo, `importacao-${adapter.modulo}.csv`);
  const chaveBloqueio = `${adapter.tipoImportacao}:${hashArquivo}`;

  return comBloqueioConfirmacaoImportacao(chaveBloqueio, async () => {
    const leitura = await criarContextoLeituraImportacao(
      adapter.modulo as import("@/lib/db/cadastros-scope").ModuloPipelineImportacao,
      userId,
    );

    const processado = await processarArquivoImportacao(adapter, {
      leitura,
      modo: "confirmacao",
      userId,
      origem,
      arquivo,
      hashArquivo,
      conteudo: entrada.conteudo,
      matrizPlanilha: entrada.matrizPlanilha,
      metadadosRelatorio: entrada.metadadosRelatorio,
      contextoSessao: overrides?.contexto,
      parseadas: overrides?.parseadas,
      linhasConferidas: overrides?.linhasConferidas,
      metaExecucao: meta,
    });

    const { preview, contexto, parseadas: validadas, linhasInternas: linhasConferidas } = processado;

    const entradaConfirmacao: EntradaConfirmacaoImportacao = {
      ...input,
      confirmacaoExplicita: input.confirmacaoExplicita ?? true,
    };
    const resumoAprovacao = validarAprovacao(preview, entradaConfirmacao, adapter.modulo);
    adapter.assertAntesDePersistir?.(userId, linhasConferidas, entradaConfirmacao, contexto);

    const dadosAprovacao: DadosAprovacaoImportacao = {
      confirmacaoExplicita: true,
      aprovadoPorUsuarioId: userId,
      aprovadoEm: agoraIso(),
      hashArquivo: preview.hashArquivo,
      importacaoParcial: resumoAprovacao.importacaoParcial,
    };

    const existenteAntes = adapter.buscarImportacaoIdempotente(hashArquivo, leitura);
    if (existenteAntes && previewSemRegistrosNovosAposConferencia(preview)) {
      anexarAcaoConfirmacao(existenteAntes, userId, true, meta, leitura);
      adapter.registrarAuditoriaConfirmacao(
        existenteAntes,
        preview.contadores,
        userId,
        leitura,
        meta,
        dadosAprovacao,
      );
      return resultadoIdempotente(preview, existenteAntes);
    }

    const existenteNaTransacao = adapter.buscarImportacaoIdempotente(hashArquivo, leitura);
    if (existenteNaTransacao && previewSemRegistrosNovosAposConferencia(preview)) {
      return resultadoIdempotente(preview, existenteNaTransacao);
    }

    const { contadores, relatorio } = executarPersistenciaAprovada(
      adapter,
      contexto,
      linhasConferidas,
      validadas,
      { origem, arquivo, userId },
      input.decisoesLinha,
      input.linhasIgnoradas,
    );

    await Promise.resolve(adapter.finalizarPersistencia(contexto, { userId, origem, arquivo, ...meta }));

    const relatorioFinal = {
      ...relatorio,
      correcoesPrevia:
        overrides?.historicoCorrecoes && overrides.historicoCorrecoes.length > 0
          ? overrides.historicoCorrecoes
          : undefined,
    };

    const processoId = input.processoId?.trim() || entrada.processoId;
    let importacao = aplicarDataBaseNaImportacao(
      adapter.montarRegistroImportacao(
        {
          userId,
          origem,
          arquivo,
          hashArquivo,
          processoId,
          contadores,
          quantidadeRegistros: preview.quantidadeRegistros,
          importacaoParcial: resumoAprovacao.importacaoParcial,
          aprovacao: dadosAprovacao,
          relatorio: relatorioFinal,
          iniciadoEm: iniciadoEmDoEnvio(userId, processoId),
          dataBase: input.dataBase ?? preview.dataBase,
          resumoInconsistencias: montarResumoInconsistencias({
            contadores: preview.contadores,
            contagensPrevia: preview.resumoAprovacao?.contagens,
            relatorio: relatorioFinal,
          }),
          resultadoFinanceiro: resultadoFinanceiroDeResumo(preview.resumoAprovacao),
        },
        leitura,
      ),
      input.dataBase ?? preview.dataBase,
    );

    const leituraArquivoObs = entrada.metadadosRelatorio?.leituraArquivo;
    if (leituraArquivoObs) {
      const metaObs = parseObservacaoImportacao(importacao.observacaoInterna);
      importacao = {
        ...importacao,
        observacaoInterna: serializarObservacaoImportacao(
          mergeObservacaoImportacao(metaObs, { leituraArquivo: leituraArquivoObs }),
        ),
      };
    }

    anexarAcaoConfirmacao(importacao, userId, false, meta, leitura);
    adapter.registrarAuditoriaConfirmacao(importacao, contadores, userId, leitura, meta, dadosAprovacao);

    const resultado: ResultadoConfirmacaoCentral = { importacao, contadores, idempotente: false };

    const escopoBase = adapter.montarEscopoPersistencia(contexto, resultado.importacao!);
    const gravacao = adapter.montarCadastrosGravacaoConfirmacao(contexto, resultado.importacao!, {
      auditoriaNovos: leitura.efeitos.auditoriaNovos,
      atribuicoesNovos: leitura.efeitos.atribuicoesNovos,
    });
    const gravou = await (
      await import("@/lib/db/repositories/catalog-persist")
    ).saveImportConfirmationToPostgres(gravacao, {
      ...escopoBase,
      importacaoIds: [...new Set([...(escopoBase.importacaoIds ?? []), resultado.importacao!.id])],
      auditoriaIds: leitura.efeitos.auditoriaNovos.map((item) => item.id),
      atribuicaoCobrancaIds: leitura.efeitos.atribuicoesNovos.map((item) => item.id),
    });
    if (!gravou) {
      throw new ImportacaoCentroError(
        "Não foi possível gravar a importação no banco de dados. Tente novamente ou contate o suporte.",
        500,
      );
    }

    if (adapter.modulo === "debitos") {
      const { reavaliarQuitacaoESituacaoUnidade } = await import("@/lib/debitos/settlement-sync");
      const ctx = contexto as {
        debitosMutaveis?: Array<{ unidadeId: number }>;
        unidadeIdsComDebitoImportado?: Set<number>;
      };
      const unitIds = ctx.unidadeIdsComDebitoImportado?.size
        ? ctx.unidadeIdsComDebitoImportado
        : new Set((ctx.debitosMutaveis ?? []).map((item) => item.unidadeId));
      for (const unitId of unitIds) {
        try {
          await reavaliarQuitacaoESituacaoUnidade(unitId, {
            userId,
            ip: meta?.ip,
            userAgent: meta?.userAgent,
            source: "importacao",
            observacao: "Reavaliação após importação de débitos (T28)",
          });
        } catch (error) {
          registrarErroSistema("importacao/confirmacao", error, `unidade ${unitId}`);
        }
      }
    }

    return resultado;
  });
}