import {
  MENSAGENS_MODELO_POR_PROCESSO_DISPARO,
  PROCESSO_DISPARO_USADO_NA_FILA,
  corpoMetaParaMensagemDisparo,
  textoMensagemDisparoWhatsappComVariaveis,
} from "@/shared/constants/disparo-whatsapp-mensagem";

const CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP = "__default__";

function chaveConexaoDisparoWhatsapp(connectionId: string | undefined | null) {
  const id = connectionId?.trim();
  if (!id || id === "legacy") return CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP;
  return id;
}

function textoEditorDisparoPersistido(mensagem?: string) {
  const bruto = mensagem?.trim() ?? "";
  if (!bruto) return "";
  if (/\{\{\d+\}\}/.test(bruto)) return corpoMetaParaMensagemDisparo(bruto);
  return bruto;
}

export type ConfigTextoMensagemDisparoMinima = {
  mensagem?: string;
  mensagensPorProcesso?: Record<string, { mensagem?: string }>;
  mensagensPorConexao?: Record<string, Record<string, { mensagem?: string }>>;
  conexoesPorCondominio?: Record<string, string>;
};

/** Texto do editor usado na fila, respeitando a conexão WhatsApp do condomínio. */
export function mensagemEditorDisparoFilaParaCondominio(
  config: ConfigTextoMensagemDisparoMinima,
  condominioId: number,
): string {
  const processoId = PROCESSO_DISPARO_USADO_NA_FILA;
  const chave = chaveConexaoDisparoWhatsapp(config.conexoesPorCondominio?.[String(condominioId)]);

  const direto = textoEditorDisparoPersistido(config.mensagensPorConexao?.[chave]?.[processoId]?.mensagem);
  if (direto) return direto;

  if (chave !== CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) {
    const padrao = textoEditorDisparoPersistido(
      config.mensagensPorConexao?.[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP]?.[processoId]?.mensagem,
    );
    if (padrao) return padrao;
  }

  const porProcesso = textoEditorDisparoPersistido(config.mensagensPorProcesso?.[processoId]?.mensagem);
  if (porProcesso) return porProcesso;

  const legado = textoEditorDisparoPersistido(config.mensagem);
  if (legado) return legado;

  return MENSAGENS_MODELO_POR_PROCESSO_DISPARO[processoId]?.trim() ?? "";
}

export function montarTextoWhatsappManualDisparoItem(params: {
  config: ConfigTextoMensagemDisparoMinima;
  condominioId: number;
  variaveisTemplate: Record<string, string> | null | undefined;
  nomeColaborador?: string;
  /** Valores exibidos na fila (contato/unidade editados na tela). */
  overrides?: Partial<Record<string, string>>;
}) {
  const editor = mensagemEditorDisparoFilaParaCondominio(params.config, params.condominioId);
  const base =
    params.variaveisTemplate && typeof params.variaveisTemplate === "object"
      ? params.variaveisTemplate
      : {};
  const variaveis = { ...base, ...params.overrides };
  return textoMensagemDisparoWhatsappComVariaveis(editor, variaveis, {
    nomeColaborador: params.nomeColaborador,
  });
}