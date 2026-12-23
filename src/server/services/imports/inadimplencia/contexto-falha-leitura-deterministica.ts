import type { ResultadoInterpretacaoRelatorioInadimplencia } from "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial";
import type { InconsistenciaValidacao } from "@/lib/importacao-centro/motor-validacao/types";

/** O que o parser tradicional conseguiu antes da classificação por IA. */
export type ContextoFalhaLeituraDeterministicaInadimplencia = {
  registrosExtraidos: number;
  formatoDetectado?: string;
  condominioNome?: string;
  codigosInconsistencia: string[];
  mensagensInconsistencia: string[];
  observacoes: string[];
};

function listarInconsistencias(inconsistencias: InconsistenciaValidacao[]) {
  const codigosInconsistencia: string[] = [];
  const mensagensInconsistencia: string[] = [];
  for (const item of inconsistencias) {
    if (item.codigo && !codigosInconsistencia.includes(item.codigo)) codigosInconsistencia.push(item.codigo);
    if (item.mensagem && !mensagensInconsistencia.includes(item.mensagem)) mensagensInconsistencia.push(item.mensagem);
  }
  return { codigosInconsistencia, mensagensInconsistencia };
}

export function montarContextoFalhaLeituraDeterministicaInadimplencia(
  relatorio: ResultadoInterpretacaoRelatorioInadimplencia | null,
  registrosExtraidos: number,
): ContextoFalhaLeituraDeterministicaInadimplencia {
  const observacoes: string[] = [];
  const inconsistencias = relatorio?.inconsistencias ?? [];
  const { codigosInconsistencia, mensagensInconsistencia } = listarInconsistencias(inconsistencias);

  if (registrosExtraidos === 0) {
    observacoes.push("A leitura tradicional (sem IA) não extraiu nenhuma linha de débito na matriz.");
  }
  if (!relatorio) {
    observacoes.push(
      "O parser padrão não montou relatório estruturado (layout pode ser composição/gestão não encaixado ou texto insuficiente).",
    );
  } else if (registrosExtraidos === 0 && codigosInconsistencia.includes("estrutural.sem_registros")) {
    observacoes.push(
      "O layout parece ter sido reconhecido, mas linhas de lançamento/unidade não foram interpretadas — ajuste temColunaCompetencia, estilosUnidade ou indiciosColunaCod.",
    );
  }

  return {
    registrosExtraidos,
    formatoDetectado: relatorio?.formato,
    condominioNome: relatorio?.condominioNome,
    codigosInconsistencia,
    mensagensInconsistencia,
    observacoes,
  };
}

export function formatarContextoFalhaParaPromptIa(contexto: ContextoFalhaLeituraDeterministicaInadimplencia): string {
  const linhas: string[] = [
    "Falha na importação pelo parser tradicional (determinístico), antes desta classificação:",
    `- Registros de débito extraídos: ${contexto.registrosExtraidos}`,
  ];
  if (contexto.formatoDetectado) linhas.push(`- Formato parcialmente detectado: ${contexto.formatoDetectado}`);
  if (contexto.condominioNome?.trim()) linhas.push(`- Condomínio lido no cabeçalho: ${contexto.condominioNome.trim()}`);
  if (contexto.codigosInconsistencia.length) {
    linhas.push(`- Códigos de inconsistência: ${contexto.codigosInconsistencia.join(", ")}`);
  }
  if (contexto.mensagensInconsistencia.length) {
    linhas.push("- Mensagens do validador:");
    for (const msg of contexto.mensagensInconsistencia.slice(0, 6)) {
      linhas.push(`  · ${msg}`);
    }
  }
  if (contexto.observacoes.length) {
    linhas.push("- Observações técnicas:");
    for (const obs of contexto.observacoes) {
      linhas.push(`  · ${obs}`);
    }
  }
  linhas.push(
    "",
    "Use este contexto junto com a amostra do PDF para escolher o perfil JSON que permita ao parser determinístico extrair os débitos.",
  );
  return linhas.join("\n");
}