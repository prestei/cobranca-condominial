export { isoDataBaseValida } from "@/shared/lib/iso-data-base";

import { createHash } from "crypto";

export function hashConteudoArquivo(conteudo: string): string {
  const normalizado = conteudo.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  return createHash("sha256").update(normalizado, "utf8").digest("hex");
}

import type { RegistroAcaoImportacao } from "@/lib/importacao-centro/historico-types";
import type { ResumoInconsistenciasImportacao } from "@/lib/importacao-centro/situacao-importacao";

export type ProvisionamentoPreviaImportacao = {
  condominioIds: number[];
  unidadeIds: number[];
  responsavelIds: number[];
  vinculoIds: number[];
};

import type { PerfilLayoutContatosUnidadesIa } from "@/lib/importacoes/contatos-unidades/perfil-layout-contatos-unidades-ia";
import type { PerfilLayoutInadimplenciaIa } from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";

/** Registro técnico (JSON em `import.observacao_interna`); não é exibido ao usuário final. */
export type LeituraArquivoObservacaoImportacao = {
  estruturaInferidaPorIa: true;
  modelo: string;
  registradoEm: string;
  notaTecnica: string;
  /** Perfil inadimplência (amostra do início do PDF). */
  perfilLayout?: PerfilLayoutInadimplenciaIa;
  /** Perfil contatos das unidades (amostra do início do PDF). */
  perfilLayoutContatos?: PerfilLayoutContatosUnidadesIa;
  paginasAmostraIa?: number;
};

export const NOTA_TECNICA_OBSERVACAO_IMPORTACAO_IA_ESTRUTURA =
  "Perfil de layout inferido por IA (OpenRouter) a partir das primeiras páginas do PDF (inadimplência ou contatos). Leitura integral do arquivo com parsers determinísticos; a IA não informa linhas, blocos, valores nem regex dinâmico.";

export type MetaObservacaoImportacao = {
  processoId?: string;
  hashArquivo?: string;
  formato?: string;
  leituraArquivo?: LeituraArquivoObservacaoImportacao;
  iniciadoEm?: string;
  aprovadoEm?: string;
  usuarioIniciouId?: number;
  usuarioAprovouId?: number;
  resumoInconsistencias?: ResumoInconsistenciasImportacao;
  resultadoFinanceiro?: { valor: string; moeda: "BRL" };
  /** Data a que se referem os valores importados (`AAAA-MM-DD`). */
  dataBase?: string;
  acoes?: RegistroAcaoImportacao[];
  /** Cadastros auxiliares criados na prévia de inadimplência (revertidos se a importação não for confirmada). */
  provisionamentoPrevia?: ProvisionamentoPreviaImportacao;
  relatorio?: {
    erros?: Array<{ linha: number; mensagem: string }>;
    ignorados?: Array<{ linha: number; mensagem: string }>;
    decisoes?: Array<{ linha: number; acao: string; motivo?: string }>;
    correcoesPrevia?: Array<{
      linha: number;
      campo: string;
      valorOriginal: string;
      valorCorrigido: string;
      aplicadoEm: string;
      usuarioId: number;
    }>;
  };
};

export function mergeObservacaoImportacao(
  base: MetaObservacaoImportacao,
  patch: Partial<MetaObservacaoImportacao>,
): MetaObservacaoImportacao {
  return {
    ...base,
    ...patch,
    relatorio: patch.relatorio ? { ...base.relatorio, ...patch.relatorio } : base.relatorio,
    resumoInconsistencias: patch.resumoInconsistencias ?? base.resumoInconsistencias,
    resultadoFinanceiro: patch.resultadoFinanceiro ?? base.resultadoFinanceiro,
    acoes: patch.acoes ?? base.acoes,
  };
}

export function parseObservacaoImportacao(texto: string): MetaObservacaoImportacao {
  const trimmed = texto.trim();
  if (!trimmed.startsWith("{")) return { relatorio: { erros: [], ignorados: [] } };
  try {
    const parsed = JSON.parse(trimmed) as MetaObservacaoImportacao;
    return parsed ?? {};
  } catch {
    return { relatorio: { erros: [{ linha: 0, mensagem: trimmed }] } };
  }
}

export function serializarObservacaoImportacao(meta: MetaObservacaoImportacao, legado?: string): string {
  const base = meta.relatorio?.erros?.length || meta.hashArquivo ? meta : { ...meta };
  if (!legado?.trim() || legado.trim().startsWith("{")) {
    return JSON.stringify(base);
  }
  return JSON.stringify({ ...base, notaLegado: legado.trim() });
}
