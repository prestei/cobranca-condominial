import {
  MENSAGENS_MODELO_POR_PROCESSO_DISPARO,
  PROCESSO_DISPARO_USADO_NA_FILA,
  corpoMetaParaMensagemDisparo,
  mensagemModeloExibicaoDisparo,
  textoMensagemDisparoWhatsappComVariaveis,
  type MensagemStatusDisparoWhatsapp,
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

type MensagemDisparoPersistida = {
  mensagem?: string;
  templateName?: string;
  mensagemStatus?: MensagemStatusDisparoWhatsapp;
};

export type ConfigTextoMensagemDisparoMinima = {
  mensagem?: string;
  templateName?: string;
  mensagemStatus?: MensagemStatusDisparoWhatsapp;
  mensagensPorProcesso?: Record<string, MensagemDisparoPersistida>;
  mensagensPorConexao?: Record<string, Record<string, MensagemDisparoPersistida>>;
  conexoesPorCondominio?: Record<string, string>;
};

function mensagemPersistidaTemCorpo(row?: MensagemDisparoPersistida | null) {
  return Boolean(row?.mensagem?.trim() || row?.templateName?.trim());
}

/**
 * Mesma resolução de `obterMensagemDisparoParaConexao` no servidor (conexão → `__default__` → legado).
 */
export function obterMensagemDisparoResolvidaCliente(
  config: ConfigTextoMensagemDisparoMinima,
  connectionId: string | undefined | null,
  processoId: string = PROCESSO_DISPARO_USADO_NA_FILA,
): MensagemDisparoPersistida | null {
  const chave = chaveConexaoDisparoWhatsapp(connectionId);
  const direto = config.mensagensPorConexao?.[chave]?.[processoId];
  if (direto && mensagemPersistidaTemCorpo(direto)) return direto;

  if (chave !== CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) {
    const padrao = config.mensagensPorConexao?.[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP]?.[processoId];
    if (padrao && mensagemPersistidaTemCorpo(padrao)) return padrao;
  }

  const porProcesso = config.mensagensPorProcesso?.[processoId];
  if (porProcesso && mensagemPersistidaTemCorpo(porProcesso)) return porProcesso;

  if (
    processoId === PROCESSO_DISPARO_USADO_NA_FILA &&
    (config.mensagem?.trim() || config.templateName?.trim())
  ) {
    return {
      mensagem: config.mensagem,
      templateName: config.templateName,
      mensagemStatus: config.mensagemStatus,
    };
  }

  return null;
}

/**
 * Texto do template **atual** na config (rascunho, em aprovação ou aprovado), pela conexão do condomínio.
 * O envio manual via wa.me não exige aprovação Meta; o disparo em lote continua exigindo.
 */
export function mensagemTemplateAtualDisparoParaCondominio(
  config: ConfigTextoMensagemDisparoMinima,
  condominioId: number,
): string {
  const processoId = PROCESSO_DISPARO_USADO_NA_FILA;
  const connectionId = config.conexoesPorCondominio?.[String(condominioId)];
  const row = obterMensagemDisparoResolvidaCliente(config, connectionId, processoId);
  const persistido = textoEditorDisparoPersistido(row?.mensagem);
  if (persistido) return persistido;
  return mensagemModeloExibicaoDisparo(processoId).trim() || MENSAGENS_MODELO_POR_PROCESSO_DISPARO[processoId]?.trim() || "";
}

export function mensagemEditorDisparoFilaParaCondominio(
  config: ConfigTextoMensagemDisparoMinima,
  condominioId: number,
): string {
  return mensagemTemplateAtualDisparoParaCondominio(config, condominioId);
}

export function montarTextoWhatsappManualDisparoItem(params: {
  config: ConfigTextoMensagemDisparoMinima;
  condominioId: number;
  variaveisTemplate: Record<string, string> | null | undefined;
  nomeColaborador?: string;
  /** Valores exibidos na fila (contato/unidade editados na tela). */
  overrides?: Partial<Record<string, string>>;
}) {
  const editor = mensagemTemplateAtualDisparoParaCondominio(params.config, params.condominioId);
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