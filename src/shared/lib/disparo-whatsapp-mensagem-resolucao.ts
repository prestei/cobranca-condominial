import {
  CATALOGO_PROCESSOS_DISPARO_WHATSAPP,
  MENSAGENS_MODELO_POR_PROCESSO_DISPARO,
  PROCESSO_DISPARO_USADO_NA_FILA,
  corpoMetaParaMensagemDisparo,
  mensagemModeloExibicaoDisparo,
  type MensagemStatusDisparoWhatsapp,
} from "@/shared/constants/disparo-whatsapp-mensagem";

export const CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP = "__default__";

export type MensagemDisparoPersistida = {
  mensagem?: string;
  templateName?: string;
  mensagemStatus?: MensagemStatusDisparoWhatsapp;
};

export type ConfigMensagensDisparo = {
  mensagem?: string;
  templateName?: string;
  mensagemStatus?: MensagemStatusDisparoWhatsapp;
  mensagensPorProcesso?: Record<string, MensagemDisparoPersistida>;
  mensagensPorConexao?: Record<string, Record<string, MensagemDisparoPersistida>>;
  conexoesPorCondominio?: Record<string, string>;
};

export function chaveConexaoDisparoWhatsapp(connectionId: string | undefined | null) {
  const id = connectionId?.trim();
  if (!id || id === "legacy") return CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP;
  return id;
}

function mensagemPersistidaTemCorpo(row?: MensagemDisparoPersistida | null) {
  return Boolean(row?.mensagem?.trim() || row?.templateName?.trim());
}

function mapaMensagensTemConteudo(mapa: Record<string, MensagemDisparoPersistida>) {
  return Object.values(mapa).some((item) => item.mensagem?.trim() || item.templateName?.trim());
}

function mapaMensagensVazio(): Record<string, MensagemDisparoPersistida> {
  const vazio: Record<string, MensagemDisparoPersistida> = {};
  for (const item of CATALOGO_PROCESSOS_DISPARO_WHATSAPP) {
    vazio[item.id] = { mensagem: "", templateName: "", mensagemStatus: "rascunho" };
  }
  return vazio;
}

function chavesConexaoEspecificasComConteudo(config: ConfigMensagensDisparo): string[] {
  const porConexao = config.mensagensPorConexao ?? {};
  return Object.keys(porConexao).filter(
    (chave) =>
      chave !== CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP &&
      mapaMensagensTemConteudo(porConexao[chave] ?? {}),
  );
}

/** Conexão WhatsApp usada no disparo do condomínio (mapa ou única conta configurada). */
export function connectionIdParaCondominioDisparo(
  config: ConfigMensagensDisparo,
  condominioId: number,
): string | undefined {
  const mapeado = config.conexoesPorCondominio?.[String(condominioId)]?.trim();
  if (mapeado && mapeado !== "legacy") return mapeado;

  const especificas = chavesConexaoEspecificasComConteudo(config);
  if (especificas.length === 1) return especificas[0];
  return undefined;
}

/** Chave em `mensagensPorConexao` usada no envio do condomínio (igual ao agrupamento do servidor). */
export function chaveConexaoDisparoParaCondominio(
  config: ConfigMensagensDisparo,
  condominioId: number | null | undefined,
): string {
  if (condominioId == null) return CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP;
  const connectionId = connectionIdParaCondominioDisparo(config, condominioId);
  const id = connectionId?.trim();
  if (!id || id === "legacy") return CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP;
  return id;
}

export function connectionIdQueryTemplatesApi(chaveConexao: string): string {
  if (!chaveConexao || chaveConexao === CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) return "";
  return chaveConexao;
}

export function mapaMensagensConexao(
  config: ConfigMensagensDisparo | null | undefined,
  chaveConexao: string,
): Record<string, MensagemDisparoPersistida> {
  const porConexao = config?.mensagensPorConexao?.[chaveConexao];
  if (porConexao && mapaMensagensTemConteudo(porConexao)) return porConexao;
  if (chaveConexao !== CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) {
    const padrao = config?.mensagensPorConexao?.[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP];
    if (padrao && mapaMensagensTemConteudo(padrao)) return padrao;
  }
  if (config?.mensagensPorProcesso && mapaMensagensTemConteudo(config.mensagensPorProcesso)) {
    return config.mensagensPorProcesso;
  }
  return mapaMensagensVazio();
}

function listarMensagensConexaoEspecificas(
  config: ConfigMensagensDisparo,
  processoId: string,
): MensagemDisparoPersistida[] {
  const porConexao = config.mensagensPorConexao ?? {};
  const lista: MensagemDisparoPersistida[] = [];
  for (const [chave, processos] of Object.entries(porConexao)) {
    if (chave === CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) continue;
    const row = processos[processoId];
    if (mensagemPersistidaTemCorpo(row)) lista.push(row!);
  }
  return lista;
}

/** Mesma resolução de `obterMensagemDisparoParaConexao` no servidor. */
export function obterMensagemDisparoResolvidaCliente(
  config: ConfigMensagensDisparo,
  connectionId: string | undefined | null,
  processoId: string = PROCESSO_DISPARO_USADO_NA_FILA,
): MensagemDisparoPersistida | null {
  const chave = chaveConexaoDisparoWhatsapp(connectionId);

  if (chave === CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) {
    const especificas = listarMensagensConexaoEspecificas(config, processoId);
    if (especificas.length === 1) return especificas[0]!;
  }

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

function textoEditorDisparoPersistido(mensagem?: string) {
  const bruto = mensagem?.trim() ?? "";
  if (!bruto) return "";
  if (/\{\{\d+\}\}/.test(bruto)) return corpoMetaParaMensagemDisparo(bruto);
  return bruto;
}

const MARCADOR_TIPO_LANCAMENTO_LEGADO =
  "[taxas condominiais / parcelas de acordo / taxas condominiais e parcelas de acordo]";

/** Parágrafo antigo do modelo de cobrança, já removido do template em Configuração. */
export function mensagemDisparoTemParagrafoLancamentoObsoleto(texto: string) {
  const bruto = texto.trim();
  if (!bruto) return false;
  if (bruto.includes(MARCADOR_TIPO_LANCAMENTO_LEGADO)) return true;
  return /Ela se refere a .+ dos meses de /i.test(bruto);
}

function textoPersistidoUtilDisparo(mensagem?: string) {
  const salva = textoEditorDisparoPersistido(mensagem);
  if (!salva || mensagemDisparoTemParagrafoLancamentoObsoleto(salva)) return "";
  return salva;
}

/** Igual à aba Mensagens (`textoExibicaoProcesso`). */
export function textoExibicaoMensagemDisparoProcesso(
  processoId: string,
  mapa: Record<string, MensagemDisparoPersistida>,
): string {
  const salva = textoPersistidoUtilDisparo(mapa[processoId]?.mensagem);
  if (salva) return salva;
  return mensagemModeloExibicaoDisparo(processoId).trim() || MENSAGENS_MODELO_POR_PROCESSO_DISPARO[processoId]?.trim() || "";
}

/**
 * Texto do editor para envio manual / pré-visualização na fila — alinhado à Configuração → Mensagens.
 */
export function textoMensagemDisparoFilaCondominio(
  config: ConfigMensagensDisparo,
  condominioId: number,
  opcoes?: { corpoEditorPorTemplateName?: Record<string, string> },
): string {
  const processoId = PROCESSO_DISPARO_USADO_NA_FILA;
  const connectionId = connectionIdParaCondominioDisparo(config, condominioId);
  const chave = chaveConexaoDisparoWhatsapp(connectionId);
  const mapa = mapaMensagensConexao(config, chave);
  const row = mapa[processoId];
  const templateName = row?.templateName?.trim();
  const doMeta = templateName ? opcoes?.corpoEditorPorTemplateName?.[templateName]?.trim() : "";
  const salva = textoPersistidoUtilDisparo(row?.mensagem);
  if (doMeta && (!salva || mensagemDisparoTemParagrafoLancamentoObsoleto(row?.mensagem ?? ""))) {
    return doMeta;
  }
  if (salva) return salva;
  if (doMeta) return doMeta;

  const resolvida = obterMensagemDisparoResolvidaCliente(config, connectionId, processoId);
  const nomeMeta = resolvida?.templateName?.trim();
  const doMetaResolvido = nomeMeta ? opcoes?.corpoEditorPorTemplateName?.[nomeMeta]?.trim() : "";
  const textoResolvido = textoPersistidoUtilDisparo(resolvida?.mensagem);
  if (doMetaResolvido && !textoResolvido) return doMetaResolvido;
  if (textoResolvido) return textoResolvido;
  if (doMetaResolvido) return doMetaResolvido;

  return textoExibicaoMensagemDisparoProcesso(processoId, mapa);
}

/** Chaves de `mensagensPorConexao` + conexões por condomínio (para buscar templates na Meta). */
export function chavesConexaoDisparoWhatsappNaConfig(config: ConfigMensagensDisparo): string[] {
  const chaves = new Set<string>([CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP]);
  for (const chave of Object.keys(config.mensagensPorConexao ?? {})) chaves.add(chave);
  for (const connectionId of Object.values(config.conexoesPorCondominio ?? {})) {
    if (connectionId?.trim()) chaves.add(chaveConexaoDisparoWhatsapp(connectionId));
  }
  return [...chaves];
}