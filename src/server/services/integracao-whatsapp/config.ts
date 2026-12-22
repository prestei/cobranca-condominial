import type { Prisma } from "@prisma/client";
import { getAppSetting, setAppSetting } from "@/lib/db/repositories/app-setting-repository";
import {
  listarIdsCondominiosDisparoWhatsappAtivo,
  mapaConexoesDisparoPorCondominio,
} from "@/lib/integracao-whatsapp/condominio-disparo-whatsapp";
import {
  CATALOGO_PROCESSOS_DISPARO_WHATSAPP,
  ORDEM_VARIAVEIS_DISPARO_WHATSAPP,
  PROCESSO_DISPARO_COBRANCA_PRAZO,
  PROCESSO_DISPARO_USADO_NA_FILA,
  normalizarChaveVariavelDisparoWhatsapp,
  type MensagemStatusDisparoWhatsapp,
} from "@/shared/constants/disparo-whatsapp-mensagem";

export const CHAVE_APP_SETTING_DISPARO_WHATSAPP = "disparo_whatsapp";

/** Conexão legada do assistente (sem `connection_id` na API). */
export const CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP = "__default__";

export function chaveConexaoConfigDisparoWhatsapp(connectionId: string | undefined | null) {
  const id = connectionId?.trim();
  if (!id || id === "legacy") return CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP;
  return id;
}

/** `__default__` → `undefined` para chamadas ao assistente. */
export function connectionIdApiDisparoWhatsapp(chaveConexao: string) {
  const chave = chaveConexao.trim();
  if (!chave || chave === CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) return undefined;
  return chave;
}

export {
  CATALOGO_PROCESSOS_DISPARO_WHATSAPP,
  MENSAGEM_MODELO_DISPARO_COBRANCA_PRAZO,
  PROCESSO_DISPARO_COBRANCA_PRAZO,
  PROCESSO_DISPARO_USADO_NA_FILA,
  ROTULOS_PROCESSO_DISPARO_WHATSAPP,
  type MensagemStatusDisparoWhatsapp,
} from "@/shared/constants/disparo-whatsapp-mensagem";

export type MensagemDisparoProcesso = {
  mensagem: string;
  templateName: string;
  mensagemStatus: MensagemStatusDisparoWhatsapp;
};

export type DisparoWhatsappConfig = {
  ativo: boolean;
  templateName: string;
  mensagem: string;
  languageCode: string;
  variaveisOrdem: string[];
  /** Vazio com `ativo` legado = todos os condomínios elegíveis; com itens = só os listados. */
  condominiosAtivos: number[];
  /** Condomínio id (string) → connection id do assistente. */
  conexoesPorCondominio: Record<string, string>;
  processoMensagemAtivo: string;
  mensagensPorProcesso: Record<string, MensagemDisparoProcesso>;
  /** Connection id (ou `__default__`) → mensagens por processo. */
  mensagensPorConexao: Record<string, Record<string, MensagemDisparoProcesso>>;
  variaveisOrdemPorConexao: Record<string, string[]>;
  languageCodePorConexao: Record<string, string>;
};

function mensagemProcessoPadrao(): MensagemDisparoProcesso {
  return {
    mensagem: "",
    templateName: "",
    mensagemStatus: "rascunho",
  };
}

function mensagensPorProcessoIniciais(): Record<string, MensagemDisparoProcesso> {
  const mapa: Record<string, MensagemDisparoProcesso> = {};
  for (const item of CATALOGO_PROCESSOS_DISPARO_WHATSAPP) {
    mapa[item.id] = mensagemProcessoPadrao();
  }
  return mapa;
}

function garantirCatalogoMensagensDisparo(
  mensagens: Record<string, MensagemDisparoProcesso>,
): Record<string, MensagemDisparoProcesso> {
  const out = { ...mensagens };
  for (const item of CATALOGO_PROCESSOS_DISPARO_WHATSAPP) {
    if (!out[item.id]) out[item.id] = mensagemProcessoPadrao();
  }
  return out;
}

function parseConexoesPorCondominio(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [chave, valor] of Object.entries(raw as Record<string, unknown>)) {
    const id = chave.trim();
    const connectionId = typeof valor === "string" ? valor.trim() : "";
    if (!id || !connectionId) continue;
    out[id] = connectionId;
  }
  return out;
}

export function configPadraoDisparoWhatsapp(): DisparoWhatsappConfig {
  return {
    ativo: false,
    templateName: "",
    mensagem: "",
    languageCode: "pt_BR",
    variaveisOrdem: [...ORDEM_VARIAVEIS_DISPARO_WHATSAPP],
    condominiosAtivos: [],
    conexoesPorCondominio: {},
    processoMensagemAtivo: PROCESSO_DISPARO_USADO_NA_FILA,
    mensagensPorProcesso: mensagensPorProcessoIniciais(),
    mensagensPorConexao: {},
    variaveisOrdemPorConexao: {},
    languageCodePorConexao: {},
  };
}

function parseMapaStringArray(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string[]> = {};
  for (const [chave, valor] of Object.entries(raw as Record<string, unknown>)) {
    const id = chaveConexaoConfigDisparoWhatsapp(chave);
    if (!Array.isArray(valor)) continue;
    const lista = valor.map((item) => String(item).trim()).filter(Boolean);
    if (lista.length > 0) out[id] = lista;
  }
  return out;
}

function parseMapaLanguageCode(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [chave, valor] of Object.entries(raw as Record<string, unknown>)) {
    const id = chaveConexaoConfigDisparoWhatsapp(chave);
    const lang = typeof valor === "string" ? valor.trim() : "";
    if (lang) out[id] = lang;
  }
  return out;
}

function clonarMensagensPorProcesso(mapa: Record<string, MensagemDisparoProcesso>) {
  return Object.fromEntries(
    Object.entries(mapa).map(([chave, valor]) => [chave, { ...valor }]),
  ) as Record<string, MensagemDisparoProcesso>;
}

function parseMensagensPorConexao(
  raw: unknown,
  legado: Pick<DisparoWhatsappConfig, "mensagem" | "templateName">,
  mensagensPorProcesso: Record<string, MensagemDisparoProcesso>,
): Record<string, Record<string, MensagemDisparoProcesso>> {
  const baseProcessos = garantirCatalogoMensagensDisparo(mensagensPorProcesso);
  const resultado: Record<string, Record<string, MensagemDisparoProcesso>> = {};

  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [chave, valor] of Object.entries(raw as Record<string, unknown>)) {
      const connectionKey = chaveConexaoConfigDisparoWhatsapp(chave);
      if (!valor || typeof valor !== "object" || Array.isArray(valor)) continue;
      const processos: Record<string, MensagemDisparoProcesso> = { ...baseProcessos };
      for (const [processoId, procRaw] of Object.entries(valor as Record<string, unknown>)) {
        if (!processoId.trim()) continue;
        processos[processoId] = parseMensagemProcesso(
          procRaw,
          processos[processoId] ?? mensagemProcessoPadrao(),
        );
      }
      resultado[connectionKey] = garantirCatalogoMensagensDisparo(processos);
    }
  }

  if (Object.keys(resultado).length === 0) {
    resultado[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP] = clonarMensagensPorProcesso(baseProcessos);
  }

  if (!resultado[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP]) {
    resultado[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP] = clonarMensagensPorProcesso(baseProcessos);
  }

  return resultado;
}

function garantirMensagensPorConexao(config: DisparoWhatsappConfig): DisparoWhatsappConfig {
  const mensagensPorConexao = parseMensagensPorConexao(
    config.mensagensPorConexao,
    { mensagem: config.mensagem, templateName: config.templateName },
    config.mensagensPorProcesso,
  );
  const variaveisOrdemPorConexao = { ...config.variaveisOrdemPorConexao };
  if (!variaveisOrdemPorConexao[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP]?.length) {
    variaveisOrdemPorConexao[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP] = [...config.variaveisOrdem];
  }
  const languageCodePorConexao = { ...config.languageCodePorConexao };
  if (!languageCodePorConexao[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP]) {
    languageCodePorConexao[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP] = config.languageCode;
  }
  return { ...config, mensagensPorConexao, variaveisOrdemPorConexao, languageCodePorConexao };
}

function parseCondominiosAtivos(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const ids = raw
    .map((item) => (typeof item === "number" ? item : Number(item)))
    .filter((id) => Number.isInteger(id) && id > 0);
  return [...new Set(ids)].sort((a, b) => a - b);
}

function normalizarVariaveisOrdem(ordem: string[]): string[] {
  const padrao = [...ORDEM_VARIAVEIS_DISPARO_WHATSAPP];
  const padraoSet = new Set<string>(padrao);
  const vistos = new Set<string>();
  const resultado: string[] = [];
  for (const chave of ordem) {
    const id = normalizarChaveVariavelDisparoWhatsapp(chave);
    if (!id || vistos.has(id) || !padraoSet.has(id)) continue;
    vistos.add(id);
    resultado.push(id);
  }
  // Só usa a lista completa quando nada foi configurado; não expande após vínculo com template Meta (ex.: 5 parâmetros).
  if (resultado.length === 0) return [...padrao];
  return resultado;
}

/** Formato canônico antes de gravar em `app_setting`. */
export function normalizarDisparoWhatsappConfig(config: DisparoWhatsappConfig): DisparoWhatsappConfig {
  const condominiosAtivos = parseCondominiosAtivos(config.condominiosAtivos);
  const conexoesPorCondominio = parseConexoesPorCondominio(config.conexoesPorCondominio);
  const conexoesFiltradas: Record<string, string> = {};
  for (const id of condominiosAtivos) {
    const connectionId = conexoesPorCondominio[String(id)];
    if (connectionId) conexoesFiltradas[String(id)] = connectionId;
  }
  const preparado = garantirMensagensPorConexao(
    sincronizarCamposLegadoMensagem({
      ...config,
      condominiosAtivos,
      conexoesPorCondominio: conexoesFiltradas,
      ativo: condominiosAtivos.length > 0,
      languageCode: config.languageCode.trim() || "pt_BR",
      variaveisOrdem: normalizarVariaveisOrdem(config.variaveisOrdem),
    }),
  );
  return parseDisparoWhatsappConfig(preparado);
}

function parseMensagemStatus(raw: unknown): MensagemStatusDisparoWhatsapp {
  if (
    raw === "aprovada" ||
    raw === "em_aprovacao" ||
    raw === "rascunho" ||
    raw === "recusada"
  ) {
    return raw;
  }
  return "rascunho";
}

function parseMensagemProcesso(raw: unknown, fallback?: MensagemDisparoProcesso): MensagemDisparoProcesso {
  const base = fallback ?? mensagemProcessoPadrao();
  if (!raw || typeof raw !== "object") return { ...base };
  const row = raw as Record<string, unknown>;
  return {
    mensagem: typeof row.mensagem === "string" ? row.mensagem : base.mensagem,
    templateName: typeof row.templateName === "string" ? row.templateName.trim() : base.templateName,
    mensagemStatus: parseMensagemStatus(row.mensagemStatus ?? base.mensagemStatus),
  };
}

function parseMensagensPorProcesso(
  raw: unknown,
  legado: Pick<DisparoWhatsappConfig, "mensagem" | "templateName">,
): Record<string, MensagemDisparoProcesso> {
  const base = configPadraoDisparoWhatsapp().mensagensPorProcesso;
  if (!raw || typeof raw !== "object") {
    const cobranca = parseMensagemProcesso(null, base[PROCESSO_DISPARO_COBRANCA_PRAZO]);
    if (legado.mensagem.trim() || legado.templateName.trim()) {
      cobranca.mensagem = legado.mensagem;
      cobranca.templateName = legado.templateName;
      cobranca.mensagemStatus = legado.templateName.trim() ? "aprovada" : "rascunho";
    }
    return { ...base, [PROCESSO_DISPARO_COBRANCA_PRAZO]: cobranca };
  }
  const row = raw as Record<string, unknown>;
  const parsed: Record<string, MensagemDisparoProcesso> = { ...base };
  for (const [chave, valor] of Object.entries(row)) {
    if (!chave.trim()) continue;
    parsed[chave] = parseMensagemProcesso(valor, base[chave] ?? mensagemProcessoPadrao());
  }
  if (!parsed[PROCESSO_DISPARO_COBRANCA_PRAZO]) {
    parsed[PROCESSO_DISPARO_COBRANCA_PRAZO] = parseMensagemProcesso(null, base[PROCESSO_DISPARO_COBRANCA_PRAZO]);
  }
  if (!parsed[PROCESSO_DISPARO_COBRANCA_PRAZO].mensagem.trim() && legado.mensagem.trim()) {
    parsed[PROCESSO_DISPARO_COBRANCA_PRAZO].mensagem = legado.mensagem;
    parsed[PROCESSO_DISPARO_COBRANCA_PRAZO].templateName = legado.templateName;
    parsed[PROCESSO_DISPARO_COBRANCA_PRAZO].mensagemStatus = legado.templateName.trim()
      ? "aprovada"
      : parsed[PROCESSO_DISPARO_COBRANCA_PRAZO].mensagemStatus;
  }
  return garantirCatalogoMensagensDisparo(parsed);
}

function sincronizarCamposLegadoMensagem(config: DisparoWhatsappConfig): DisparoWhatsappConfig {
  const mensagensPorProcesso = garantirCatalogoMensagensDisparo(config.mensagensPorProcesso);
  const fila =
    mensagensPorProcesso[PROCESSO_DISPARO_USADO_NA_FILA] ??
    mensagensPorProcesso[PROCESSO_DISPARO_COBRANCA_PRAZO] ??
    mensagemProcessoPadrao();
  return {
    ...config,
    processoMensagemAtivo: PROCESSO_DISPARO_USADO_NA_FILA,
    mensagem: fila.mensagem,
    templateName: fila.templateName,
    mensagensPorProcesso,
  };
}

export function obterMensagemProcessoDisparo(
  config: DisparoWhatsappConfig,
  processoId = config.processoMensagemAtivo,
): MensagemDisparoProcesso {
  const id = processoId.trim() || PROCESSO_DISPARO_COBRANCA_PRAZO;
  return config.mensagensPorProcesso[id] ?? mensagemProcessoPadrao();
}

export function definirMensagemProcessoDisparo(
  config: DisparoWhatsappConfig,
  processoId: string,
  patch: Partial<MensagemDisparoProcesso>,
): DisparoWhatsappConfig {
  return definirMensagemDisparoParaConexao(
    config,
    CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP,
    processoId,
    patch,
  );
}

function listarMensagensProcessoConexoesEspecificas(
  cfg: DisparoWhatsappConfig,
  processoId: string,
): MensagemDisparoProcesso[] {
  const lista: MensagemDisparoProcesso[] = [];
  for (const [chave, processos] of Object.entries(cfg.mensagensPorConexao ?? {})) {
    if (chave === CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) continue;
    const row = processos[processoId];
    if (row && (row.mensagem.trim() || row.templateName.trim())) lista.push(row);
  }
  return lista;
}

export function obterMensagemDisparoParaConexao(
  config: DisparoWhatsappConfig,
  connectionId: string | undefined | null,
  processoId = PROCESSO_DISPARO_COBRANCA_PRAZO,
): MensagemDisparoProcesso {
  const id = processoId.trim() || PROCESSO_DISPARO_COBRANCA_PRAZO;
  const chave = chaveConexaoConfigDisparoWhatsapp(connectionId);
  const cfg = garantirMensagensPorConexao(config);
  if (chave === CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) {
    const especificas = listarMensagensProcessoConexoesEspecificas(cfg, id);
    if (especificas.length === 1) return especificas[0]!;
  }
  const direto = cfg.mensagensPorConexao[chave]?.[id];
  if (direto && (direto.mensagem.trim() || direto.templateName.trim())) return direto;
  if (chave !== CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) {
    const padrao = cfg.mensagensPorConexao[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP]?.[id];
    if (padrao && (padrao.mensagem.trim() || padrao.templateName.trim())) return padrao;
  }
  return obterMensagemProcessoDisparo(cfg, id);
}

export function obterVariaveisOrdemDisparoParaConexao(
  config: DisparoWhatsappConfig,
  connectionId: string | undefined | null,
): string[] {
  const cfg = garantirMensagensPorConexao(config);
  const chave = chaveConexaoConfigDisparoWhatsapp(connectionId);
  const ordem =
    cfg.variaveisOrdemPorConexao[chave] ??
    (chave !== CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP
      ? cfg.variaveisOrdemPorConexao[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP]
      : undefined) ??
    cfg.variaveisOrdem;
  return normalizarVariaveisOrdem(ordem);
}

export function obterLanguageCodeDisparoParaConexao(
  config: DisparoWhatsappConfig,
  connectionId: string | undefined | null,
): string {
  const cfg = garantirMensagensPorConexao(config);
  const chave = chaveConexaoConfigDisparoWhatsapp(connectionId);
  return (
    cfg.languageCodePorConexao[chave]?.trim() ||
    (chave !== CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP
      ? cfg.languageCodePorConexao[CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP]?.trim()
      : "") ||
    cfg.languageCode.trim() ||
    "pt_BR"
  );
}

export function definirMensagemDisparoParaConexao(
  config: DisparoWhatsappConfig,
  connectionKey: string,
  processoId: string,
  patch: Partial<MensagemDisparoProcesso>,
  opcoes?: { variaveisOrdem?: string[]; languageCode?: string },
): DisparoWhatsappConfig {
  const chave = chaveConexaoConfigDisparoWhatsapp(connectionKey);
  const id = processoId.trim() || PROCESSO_DISPARO_COBRANCA_PRAZO;
  const cfg = garantirMensagensPorConexao(config);
  const processosAtuais =
    cfg.mensagensPorConexao[chave] ?? clonarMensagensPorProcesso(cfg.mensagensPorProcesso);
  const atual = processosAtuais[id] ?? mensagemProcessoPadrao();
  const proxima = { ...atual, ...patch };
  const mensagensPorConexao = {
    ...cfg.mensagensPorConexao,
    [chave]: {
      ...processosAtuais,
      [id]: proxima,
    },
  };

  let proximo: DisparoWhatsappConfig = {
    ...cfg,
    mensagensPorConexao,
    variaveisOrdemPorConexao: { ...cfg.variaveisOrdemPorConexao },
    languageCodePorConexao: { ...cfg.languageCodePorConexao },
  };

  if (opcoes?.variaveisOrdem?.length) {
    proximo.variaveisOrdemPorConexao[chave] = normalizarVariaveisOrdem(opcoes.variaveisOrdem);
  }
  if (opcoes?.languageCode?.trim()) {
    proximo.languageCodePorConexao[chave] = opcoes.languageCode.trim();
  }

  if (chave === CHAVE_CONEXAO_PADRAO_DISPARO_WHATSAPP) {
    proximo = {
      ...proximo,
      mensagensPorProcesso: {
        ...proximo.mensagensPorProcesso,
        [id]: proxima,
      },
      variaveisOrdem:
        proximo.variaveisOrdemPorConexao[chave] ?? proximo.variaveisOrdem,
      languageCode:
        proximo.languageCodePorConexao[chave]?.trim() || proximo.languageCode,
    };
    proximo = sincronizarCamposLegadoMensagem(proximo);
  }

  return proximo;
}

export { mensagemModeloExibicaoDisparo } from "@/shared/constants/disparo-whatsapp-mensagem";

export function parseDisparoWhatsappConfig(raw: unknown): DisparoWhatsappConfig {
  const base = configPadraoDisparoWhatsapp();
  if (!raw || typeof raw !== "object") return base;
  const row = raw as Record<string, unknown>;
  const ordem = row.variaveisOrdem;
  const mensagemLegado = typeof row.mensagem === "string" ? row.mensagem : base.mensagem;
  const templateLegado = typeof row.templateName === "string" ? row.templateName.trim() : base.templateName;
  const processoMensagemAtivo =
    typeof row.processoMensagemAtivo === "string" && row.processoMensagemAtivo.trim()
      ? row.processoMensagemAtivo.trim()
      : base.processoMensagemAtivo;
  const parsed: DisparoWhatsappConfig = {
    ativo: row.ativo === true,
    templateName: templateLegado,
    mensagem: mensagemLegado,
    languageCode:
      typeof row.languageCode === "string" && row.languageCode.trim()
        ? row.languageCode.trim()
        : base.languageCode,
    variaveisOrdem: Array.isArray(ordem)
      ? ordem.map((item) => String(item).trim()).filter(Boolean)
      : base.variaveisOrdem,
    condominiosAtivos: parseCondominiosAtivos(row.condominiosAtivos ?? row.condominios_ativos),
    conexoesPorCondominio: parseConexoesPorCondominio(
      row.conexoesPorCondominio ?? row.conexoes_por_condominio,
    ),
    processoMensagemAtivo,
    mensagensPorProcesso: parseMensagensPorProcesso(row.mensagensPorProcesso, {
      mensagem: mensagemLegado,
      templateName: templateLegado,
    }),
    mensagensPorConexao: {},
    variaveisOrdemPorConexao: parseMapaStringArray(
      row.variaveisOrdemPorConexao ?? row.variaveis_ordem_por_conexao,
    ),
    languageCodePorConexao: parseMapaLanguageCode(
      row.languageCodePorConexao ?? row.language_code_por_conexao,
    ),
  };
  const comConexoes = garantirMensagensPorConexao(
    sincronizarCamposLegadoMensagem({
      ...parsed,
      mensagensPorConexao: parseMensagensPorConexao(
        row.mensagensPorConexao ?? row.mensagens_por_conexao,
        { mensagem: mensagemLegado, templateName: templateLegado },
        parsed.mensagensPorProcesso,
      ),
    }),
  );
  return comConexoes;
}

let configMemoria: DisparoWhatsappConfig | null = null;

export function obterConfigDisparoWhatsappMemoria(): DisparoWhatsappConfig {
  return configMemoria ?? configPadraoDisparoWhatsapp();
}

/** Lê `app_setting.disparo_whatsapp` e atualiza o cache em memória. */
export async function carregarConfigDisparoWhatsappDoPostgres(): Promise<DisparoWhatsappConfig> {
  const valor = await getAppSetting(CHAVE_APP_SETTING_DISPARO_WHATSAPP);
  const idsCondominios = await listarIdsCondominiosDisparoWhatsappAtivo();
  const conexoesPorCondominio = await mapaConexoesDisparoPorCondominio();
  const config = normalizarDisparoWhatsappConfig({
    ...parseDisparoWhatsappConfig(valor),
    condominiosAtivos: idsCondominios,
    conexoesPorCondominio,
  });
  configMemoria = config;
  return config;
}

export async function hidratarConfigDisparoWhatsappDoPostgres(): Promise<void> {
  await carregarConfigDisparoWhatsappDoPostgres();
}

export async function salvarConfigDisparoWhatsapp(config: DisparoWhatsappConfig): Promise<DisparoWhatsappConfig> {
  const normalizada = normalizarDisparoWhatsappConfig(config);
  await setAppSetting(CHAVE_APP_SETTING_DISPARO_WHATSAPP, normalizada as Prisma.InputJsonValue);
  configMemoria = normalizada;
  return normalizada;
}