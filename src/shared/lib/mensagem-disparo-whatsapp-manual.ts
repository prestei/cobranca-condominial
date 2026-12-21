import {
  MENSAGENS_MODELO_POR_PROCESSO_DISPARO,
  PROCESSO_DISPARO_USADO_NA_FILA,
  corpoMetaParaMensagemDisparo,
  mensagemModeloExibicaoDisparo,
  ordemVariaveisParaCorpoMetaAprovado,
  textoMensagemDisparoWhatsappComVariaveis,
  type MensagemStatusDisparoWhatsapp,
} from "@/shared/constants/disparo-whatsapp-mensagem";
import { rotuloTipoLancamento } from "@/lib/integracao-whatsapp/montar-variaveis";

const CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP = "__default__";

function chaveConexaoDisparoWhatsapp(connectionId: string | undefined | null) {
  const id = connectionId?.trim();
  if (!id || id === "legacy") return CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP;
  return id;
}

function textoEditorDisparoPersistido(mensagem?: string, ordem?: readonly string[]) {
  const bruto = mensagem?.trim() ?? "";
  if (!bruto) return "";
  if (/\{\{\d+\}\}/.test(bruto)) {
    const ordemInferida =
      ordem && ordem.length > 0 ? ordem : ordemVariaveisParaCorpoMetaAprovado(bruto);
    return corpoMetaParaMensagemDisparo(bruto, ordemInferida.length > 0 ? ordemInferida : undefined);
  }
  return bruto;
}

type MensagemDisparoPersistida = {
  mensagem?: string;
  templateName?: string;
  mensagemStatus?: MensagemStatusDisparoWhatsapp | string;
};

export type ConfigTextoMensagemDisparoMinima = {
  mensagem?: string;
  templateName?: string;
  mensagemStatus?: MensagemStatusDisparoWhatsapp;
  mensagensPorProcesso?: Record<string, MensagemDisparoPersistida>;
  mensagensPorConexao?: Record<string, Record<string, MensagemDisparoPersistida>>;
  conexoesPorCondominio?: Record<string, string>;
  variaveisOrdem?: string[];
  variaveisOrdemPorConexao?: Record<string, string[]>;
};

function mensagemPersistidaTemCorpo(row?: MensagemDisparoPersistida | null) {
  return Boolean(row?.mensagem?.trim() || row?.templateName?.trim());
}

function mensagemPersistidaTemTexto(row?: MensagemDisparoPersistida | null) {
  return Boolean(row?.mensagem?.trim());
}

function ordemVariaveisDaConexao(
  config: ConfigTextoMensagemDisparoMinima,
  connectionId: string | undefined | null,
) {
  const chave = chaveConexaoDisparoWhatsapp(connectionId);
  const daConexao = config.variaveisOrdemPorConexao?.[chave];
  if (daConexao && daConexao.length > 0) return daConexao;
  if (chave !== CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) {
    const padrao = config.variaveisOrdemPorConexao?.[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP];
    if (padrao && padrao.length > 0) return padrao;
  }
  return config.variaveisOrdem;
}

/**
 * Sem vínculo no condomínio, o painel edita o único número conectado.
 * O envio manual precisa ler o mesmo texto, e não o modelo legado em `__default__`.
 */
function conexaoDisparoParaCondominio(
  config: ConfigTextoMensagemDisparoMinima,
  condominioId: number,
  processoId: string,
) {
  const mapeada = config.conexoesPorCondominio?.[String(condominioId)]?.trim();
  if (mapeada) return mapeada;

  const conexoesComTexto = Object.entries(config.mensagensPorConexao ?? {})
    .filter(([chave, processos]) => {
      if (chave === CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) return false;
      return mensagemPersistidaTemTexto(processos?.[processoId]);
    })
    .map(([chave]) => chave);

  if (conexoesComTexto.length === 1) return conexoesComTexto[0];
  return undefined;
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
  if (direto && mensagemPersistidaTemTexto(direto)) return direto;

  if (chave !== CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) {
    const padrao = config.mensagensPorConexao?.[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP]?.[processoId];
    if (padrao && mensagemPersistidaTemTexto(padrao)) return padrao;
  }

  const porProcesso = config.mensagensPorProcesso?.[processoId];
  if (porProcesso && mensagemPersistidaTemTexto(porProcesso)) return porProcesso;

  if (direto && mensagemPersistidaTemCorpo(direto)) return direto;
  if (chave !== CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) {
    const padrao = config.mensagensPorConexao?.[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP]?.[processoId];
    if (padrao && mensagemPersistidaTemCorpo(padrao)) return padrao;
  }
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
  const connectionId = conexaoDisparoParaCondominio(config, condominioId, processoId);
  const row = obterMensagemDisparoResolvidaCliente(config, connectionId, processoId);
  const persistido = textoEditorDisparoPersistido(
    row?.mensagem,
    ordemVariaveisDaConexao(config, connectionId),
  );
  if (persistido) return persistido;
  // Template vinculado sem corpo: não substitui pelo modelo de fábrica, que pode divergir do texto configurado.
  if (row?.templateName?.trim()) return "";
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
  const variaveis: Record<string, string> = { ...base };
  for (const [chave, valor] of Object.entries(params.overrides ?? {})) {
    if (typeof valor === "string") variaveis[chave] = valor;
  }
  const tipoAtual = variaveis.tipo_lancamento?.trim() ?? "";
  if (!tipoAtual || /^\d{1,2}\/\d{4}$/.test(tipoAtual)) {
    variaveis.tipo_lancamento = rotuloTipoLancamento(variaveis.descricao_debito ?? "");
  }
  return textoMensagemDisparoWhatsappComVariaveis(editor, variaveis, {
    nomeColaborador: params.nomeColaborador,
  });
}

/** Completa o texto do template vinculado quando a config guardou só o nome na Meta. */
export async function hidratarMensagensDisparoSemCorpo(
  config: ConfigTextoMensagemDisparoMinima,
): Promise<ConfigTextoMensagemDisparoMinima> {
  const processoId = PROCESSO_DISPARO_USADO_NA_FILA;
  const conexoes = config.mensagensPorConexao ?? {};
  const pendentes = Object.entries(conexoes).filter(([, processos]) => {
    const row = processos?.[processoId];
    return Boolean(row?.templateName?.trim() && !row.mensagem?.trim());
  });
  if (pendentes.length === 0) return config;

  const mensagensPorConexao = { ...conexoes };
  let mudou = false;

  for (const [chave, processos] of pendentes) {
    const row = processos[processoId];
    if (!row?.templateName?.trim()) continue;
    const connectionQuery = chave === CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP ? "" : chave;
    const url = connectionQuery
      ? `/api/integracao-whatsapp/templates?connectionId=${encodeURIComponent(connectionQuery)}`
      : "/api/integracao-whatsapp/templates";
    try {
      const response = await fetch(url, { credentials: "same-origin" });
      if (!response.ok) continue;
      const data = (await response.json()) as {
        templates?: Array<{ name: string; body: string }>;
      };
      const template = (data.templates ?? []).find((item) => item.name === row.templateName);
      const corpo = template?.body?.trim() ?? "";
      if (!corpo) continue;
      const ordem = ordemVariaveisParaCorpoMetaAprovado(corpo, "");
      mensagensPorConexao[chave] = {
        ...processos,
        [processoId]: {
          ...row,
          mensagem: corpoMetaParaMensagemDisparo(corpo, ordem.length > 0 ? ordem : undefined),
        },
      };
      mudou = true;
    } catch {
      continue;
    }
  }

  return mudou ? { ...config, mensagensPorConexao } : config;
}
