import type { ContadoresImportacao } from "@/lib/importacao-centro/types";
import type { ResumoAprovacaoImportacao } from "@/shared/types/import-approval";

export const SITUACOES_IMPORTACAO = [
  "Em processamento",
  "Aguardando conferencia",
  "Aguardando aprovacao",
  "Aprovada",
  "Concluida",
  "Concluida parcialmente",
  "Cancelada",
  "Rejeitada",
  "Falhou",
] as const;

export type { ResumoInconsistenciasImportacao, SituacaoImportacao } from "@/shared/types/import-status";
import type { ResumoInconsistenciasImportacao, SituacaoImportacao } from "@/shared/types/import-status";
export {
  badgeVariantSituacaoImportacao,
  importacaoConcluidaOuParcial,
  importacaoExibeNoHistorico,
  normalizarSituacaoImportacao,
  rotuloSituacaoImportacao,
  SITUACOES_IMPORTACAO_FILTRO,
} from "@/shared/lib/importacao";
import { normalizarSituacaoImportacao } from "@/shared/lib/importacao";

function contarLinhasNaoGravadasPorProblema(contadores: ContadoresImportacao): number {
  return (
    contadores.erros +
    contadores.ignorados +
    contadores.revisoes +
    contadores.manualProtegido
  );
}

/** Situação final com base nos contadores reais da gravação (duplicados não indicam parcial). */
export function resolverSituacaoFinalImportacao(params: {
  contadores: ContadoresImportacao;
  importacaoParcial: boolean;
  idempotente?: boolean;
}): SituacaoImportacao {
  const gravados = params.contadores.novos + params.contadores.atualizacoes;
  const exclusoesPorProblema = contarLinhasNaoGravadasPorProblema(params.contadores);

  if (gravados === 0 && params.contadores.erros > 0) {
    return "Falhou";
  }
  if (gravados > 0 && exclusoesPorProblema > 0) {
    return "Concluida parcialmente";
  }
  if (gravados > 0 || params.idempotente) {
    return "Concluida";
  }
  if (params.contadores.erros > 0) {
    return "Falhou";
  }
  return "Concluida";
}

/** Sucesso operacional na UI: gravou o previsto; só duplicados/ignorados esperados não contam como falha. */
export function importacaoGravacaoSemExclusaoPorProblema(contadores: {
  novos: number;
  atualizados: number;
  erros: number;
  manualProtegido?: number;
}): boolean {
  const gravados = contadores.novos + contadores.atualizados;
  if (gravados === 0) return false;
  const manual = contadores.manualProtegido ?? 0;
  return contadores.erros === 0 && manual === 0;
}

export function montarResumoInconsistencias(params: {
  contadores: ContadoresImportacao;
  contagensPrevia?: { erros: number; atencao: number };
  relatorio?: {
    erros?: Array<{ linha: number; mensagem: string }>;
    ignorados?: Array<{ linha: number; mensagem: string }>;
  };
}): ResumoInconsistenciasImportacao {
  const erros = params.contagensPrevia?.erros ?? params.contadores.erros;
  const atencao = params.contagensPrevia?.atencao ?? 0;
  const amostra: Array<{ linha: number; mensagem: string }> = [];
  const pushAmostra = (items?: Array<{ linha: number; mensagem: string }>) => {
    if (!items) return;
    for (const item of items) {
      if (amostra.length >= 25) break;
      amostra.push({ linha: item.linha, mensagem: item.mensagem });
    }
  };
  pushAmostra(params.relatorio?.erros);
  pushAmostra(params.relatorio?.ignorados);

  return {
    erros,
    atencao,
    duplicados: params.contadores.duplicados,
    revisoes: params.contadores.revisoes,
    manualProtegido: params.contadores.manualProtegido,
    ignorados: params.contadores.ignorados,
    amostra,
  };
}

export function resultadoFinanceiroDeResumo(
  resumo?: Pick<ResumoAprovacaoImportacao, "totalFinanceiro">,
): { valor: string; moeda: "BRL" } | undefined {
  if (!resumo?.totalFinanceiro) return undefined;
  return resumo.totalFinanceiro;
}
