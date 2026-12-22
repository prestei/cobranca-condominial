import "server-only";

import { adaptadorImportacaoContatosUnidades } from "@/lib/importacao-centro/adaptadores/contatos-unidades";
import { ImportacaoCentroError } from "@/lib/importacao-centro";
import { corrigirLinhaPreviaContatosUnidades } from "@/lib/importacao-centro/correcao-previa/servico";
import {
  criarServicoImportacaoModulo,
  mapearPreviewImportacaoModulo,
  type PreviewImportacaoModulo,
  type ResultadoConfirmacaoModulo,
} from "@/lib/importacoes/preview-importacao-modulo";
import type { RegistroHistoricoCorrecaoPrevia } from "@/shared/types/import-preview-correction";
import { registrarLogSistema } from "@/server/lib/log-sistema";

export { isoDataBaseValida } from "@/lib/importacoes/hash-arquivo";

const servicoCondominios = criarServicoImportacaoModulo("condominios");
export { ImportacaoCentroError as ImportacaoCondominiosError };
export type { PreviewImportacaoModulo as PreviewImportacaoCondominios, ResultadoConfirmacaoModulo as ResultadoConfirmacaoCondominios };
export const previewImportacaoCondominios = servicoCondominios.preview;
export const confirmarImportacaoCondominios = servicoCondominios.confirmar;

const servicoContatosUnidades = criarServicoImportacaoModulo("contatos-unidades");
export { ImportacaoCentroError as ImportacaoContatosUnidadesError };
export type {
  PreviewImportacaoModulo as PreviewImportacaoContatosUnidades,
  ResultadoConfirmacaoModulo as ResultadoConfirmacaoContatosUnidades,
};
export const previewImportacaoContatosUnidades = servicoContatosUnidades.preview;
export const confirmarImportacaoContatosUnidades = servicoContatosUnidades.confirmar;

export type ResultadoCorrecaoPreviewContatosUnidades = {
  preview: PreviewImportacaoModulo;
  linha: PreviewImportacaoModulo["linhas"][number];
  historicoCorrecoes: RegistroHistoricoCorrecaoPrevia[];
  correcaoAceita: boolean;
};

export async function corrigirLinhaPreviewImportacaoContatosUnidades(
  userId: number,
  input: {
    sessaoPreviaId: string;
    hashArquivo: string;
    linha: number;
    campos: Record<string, string>;
  },
): Promise<ResultadoCorrecaoPreviewContatosUnidades> {
  const resultado = await corrigirLinhaPreviaContatosUnidades(
    userId,
    input,
    adaptadorImportacaoContatosUnidades,
  );
  const preview = mapearPreviewImportacaoModulo(resultado.preview, "contatos-unidades", {
    sessaoPreviaId: input.sessaoPreviaId,
    userId,
    hashArquivo: input.hashArquivo,
  });
  const linhaSerializada = preview.linhas.find((item) => item.linha === input.linha);
  if (!linhaSerializada) {
    throw new ImportacaoCentroError("Linha não encontrada após correção.", 500);
  }
  return {
    preview,
    linha: linhaSerializada,
    historicoCorrecoes: resultado.historicoCorrecoes,
    correcaoAceita: resultado.correcaoAceita,
  };
}

const servicoResponsaveis = criarServicoImportacaoModulo("responsaveis");
export { ImportacaoCentroError as ImportacaoResponsaveisError };
export type { PreviewImportacaoModulo as PreviewImportacaoResponsaveis, ResultadoConfirmacaoModulo as ResultadoConfirmacaoResponsaveis };
export const previewImportacaoResponsaveis = servicoResponsaveis.preview;
export const confirmarImportacaoResponsaveis = servicoResponsaveis.confirmar;

const servicoUnidades = criarServicoImportacaoModulo("unidades");
export { ImportacaoCentroError as ImportacaoUnidadesError };
export type { PreviewImportacaoModulo as PreviewImportacaoUnidades, ResultadoConfirmacaoModulo as ResultadoConfirmacaoUnidades };
export const previewImportacaoUnidades = servicoUnidades.preview;
export const confirmarImportacaoUnidades = servicoUnidades.confirmar;

type EntradaLogImportacao = {
  codigo: string;
  processoId?: string;
  modulo?: string;
  detalhe?: string;
};

/** Registro técnico sem conteúdo do arquivo nem PII. */
export function registrarErroTecnicoImportacao(entrada: EntradaLogImportacao) {
  const payload = {
    evento: "importacao_arquivo",
    codigo: entrada.codigo,
    processoId: entrada.processoId,
    modulo: entrada.modulo,
    detalhe: entrada.detalhe,
    quando: new Date().toISOString(),
  };
  void registrarLogSistema({
    nivel: "erro",
    origem: `importacao/${entrada.modulo ?? "arquivo"}`,
    mensagem: entrada.codigo,
    detalhe: JSON.stringify(payload),
  });
}