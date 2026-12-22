import { textoMensagemDisparoWhatsappComVariaveis } from "@/shared/constants/disparo-whatsapp-mensagem";
import {
  type ConfigMensagensDisparo,
  textoMensagemDisparoFilaCondominio,
} from "@/shared/lib/disparo-whatsapp-mensagem-resolucao";

export type { ConfigMensagensDisparo as ConfigTextoMensagemDisparoMinima } from "@/shared/lib/disparo-whatsapp-mensagem-resolucao";

export {
  CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP,
  chaveConexaoDisparoWhatsapp,
  chavesConexaoDisparoWhatsappNaConfig,
  connectionIdParaCondominioDisparo,
  connectionIdQueryTemplatesApi,
  mapaMensagensConexao,
  obterMensagemDisparoResolvidaCliente,
  textoMensagemDisparoFilaCondominio as mensagemTemplateAtualDisparoParaCondominio,
  textoMensagemDisparoFilaCondominio as mensagemEditorDisparoFilaParaCondominio,
} from "@/shared/lib/disparo-whatsapp-mensagem-resolucao";

export function montarTextoWhatsappManualDisparoItem(params: {
  config: ConfigMensagensDisparo;
  condominioId: number;
  variaveisTemplate: Record<string, string> | null | undefined;
  nomeColaborador?: string;
  corpoEditorPorTemplateName?: Record<string, string>;
  overrides?: Partial<Record<string, string>>;
}) {
  const editor = textoMensagemDisparoFilaCondominio(params.config, params.condominioId, {
    corpoEditorPorTemplateName: params.corpoEditorPorTemplateName,
  });
  if (!editor.trim()) return "";
  const base =
    params.variaveisTemplate && typeof params.variaveisTemplate === "object"
      ? params.variaveisTemplate
      : {};
  const variaveis = { ...base, ...params.overrides };
  return textoMensagemDisparoWhatsappComVariaveis(editor, variaveis, {
    nomeColaborador: params.nomeColaborador,
  });
}