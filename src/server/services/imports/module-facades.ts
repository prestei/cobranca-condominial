import "server-only";

import { ImportacaoCentroError } from "@/lib/importacao-centro";
import {
  criarServicoImportacaoModulo,
  type PreviewImportacaoModulo,
  type ResultadoConfirmacaoModulo,
} from "@/lib/importacoes/preview-importacao-modulo";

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
  console.error(JSON.stringify(payload));
}