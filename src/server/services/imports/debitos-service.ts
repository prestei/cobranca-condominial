export type {
  LinhaPreviewImportacaoDebito,
  PreviewImportacaoDebitos,
  ResultadoAtribuirCondominioPreviewDebitos,
  ResultadoConfirmacaoDebitos,
  ResultadoCorrecaoPreviewDebitos,
} from "@/shared/types/debitos-import-preview";

import type {
  PreviewImportacaoDebitos,
  ResultadoAtribuirCondominioPreviewDebitos,
  ResultadoConfirmacaoDebitos,
  ResultadoCorrecaoPreviewDebitos,
} from "@/shared/types/debitos-import-preview";
import { adaptadorImportacaoDebitos } from "@/lib/importacao-centro/adaptadores/debitos";
import {
  atribuirCondominioArquivoPreviaDebitos,
  corrigirLinhaPreviaDebitos,
} from "@/lib/importacao-centro/correcao-previa/servico";
import {
  criarServicoImportacaoModulo,
  ImportacaoCentroError,
  mapearPreviewImportacaoModulo,
  type PreviewImportacaoModulo,
  type ResultadoConfirmacaoModulo,
} from "@/lib/importacoes/preview-importacao-modulo";

export { ImportacaoCentroError as ImportacaoDebitosError };

const servico = criarServicoImportacaoModulo("debitos");

export const previewImportacaoDebitos = servico.preview as (
  userId: number,
  input: Parameters<typeof servico.preview>[1],
) => Promise<PreviewImportacaoDebitos>;

export async function confirmarImportacaoDebitos(
  userId: number,
  input: Parameters<typeof servico.confirmar>[1],
  meta?: Parameters<typeof servico.confirmar>[2],
): Promise<ResultadoConfirmacaoDebitos> {
  const { listarCondominiosComplementoCadastroAposImportacaoDebitos } = await import(
    "@/lib/importacoes/inadimplencia/complemento-cadastro-condominio-pos-importacao"
  );
  const resultado = await servico.confirmar(userId, input, meta);
  const complementoCadastroCondominios = await listarCondominiosComplementoCadastroAposImportacaoDebitos(
    userId,
    resultado.importacao,
  );
  return {
    ...resultado,
    complementoCadastroCondominios:
      complementoCadastroCondominios.length > 0 ? complementoCadastroCondominios : undefined,
  };
}

export async function corrigirLinhaPreviewImportacaoDebitos(
  userId: number,
  input: {
    sessaoPreviaId: string;
    hashArquivo: string;
    linha: number;
    campos: Record<string, string>;
  },
): Promise<ResultadoCorrecaoPreviewDebitos> {
  const resultado = await corrigirLinhaPreviaDebitos(userId, input, adaptadorImportacaoDebitos);
  const preview = mapearPreviewImportacaoModulo(resultado.preview, "debitos", {
    sessaoPreviaId: input.sessaoPreviaId,
    userId,
    hashArquivo: input.hashArquivo,
  }) as PreviewImportacaoDebitos;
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

export async function atribuirCondominioPreviewImportacaoDebitos(
  userId: number,
  input: {
    sessaoPreviaId: string;
    hashArquivo: string;
    condominioId: number;
  },
): Promise<ResultadoAtribuirCondominioPreviewDebitos> {
  const resultado = await atribuirCondominioArquivoPreviaDebitos(userId, input, adaptadorImportacaoDebitos);
  const preview = mapearPreviewImportacaoModulo(resultado.preview, "debitos", {
    sessaoPreviaId: input.sessaoPreviaId,
    userId,
    hashArquivo: input.hashArquivo,
  }) as PreviewImportacaoDebitos;
  return { preview };
}

export { listarImportacoesHistorico as listarImportacoes } from "@/lib/importacoes/historico-service";
