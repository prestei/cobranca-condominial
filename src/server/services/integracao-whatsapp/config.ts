import type { Prisma } from "@prisma/client";
import { getAppSetting, setAppSetting } from "@/lib/db/repositories/app-setting-repository";
import {
  CATALOGO_PROCESSOS_DISPARO_WHATSAPP,
  PROCESSO_DISPARO_COBRANCA_PRAZO,
  PROCESSO_DISPARO_USADO_NA_FILA,
  type MensagemStatusDisparoWhatsapp,
} from "@/shared/constants/disparo-whatsapp-mensagem";

export const CHAVE_APP_SETTING_DISPARO_WHATSAPP = "disparo_whatsapp";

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
  processoMensagemAtivo: string;
  mensagensPorProcesso: Record<string, MensagemDisparoProcesso>;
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

export function configPadraoDisparoWhatsapp(): DisparoWhatsappConfig {
  return {
    ativo: false,
    templateName: "",
    mensagem: "",
    languageCode: "pt_BR",
    variaveisOrdem: ["nome", "condominio", "unidade"],
    condominiosAtivos: [],
    processoMensagemAtivo: PROCESSO_DISPARO_USADO_NA_FILA,
    mensagensPorProcesso: mensagensPorProcessoIniciais(),
  };
}

function parseCondominiosAtivos(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const ids = raw
    .map((item) => (typeof item === "number" ? item : Number(item)))
    .filter((id) => Number.isInteger(id) && id > 0);
  return [...new Set(ids)];
}

function parseMensagemStatus(raw: unknown): MensagemStatusDisparoWhatsapp {
  if (raw === "aprovada" || raw === "em_aprovacao" || raw === "rascunho") return raw;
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
  const id = processoId.trim() || PROCESSO_DISPARO_COBRANCA_PRAZO;
  const atual = obterMensagemProcessoDisparo(config, id);
  const proxima = { ...atual, ...patch };
  const mensagensPorProcesso = {
    ...config.mensagensPorProcesso,
    [id]: proxima,
  };
  return sincronizarCamposLegadoMensagem({
    ...config,
    mensagensPorProcesso,
  });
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
    condominiosAtivos: parseCondominiosAtivos(row.condominiosAtivos),
    processoMensagemAtivo,
    mensagensPorProcesso: parseMensagensPorProcesso(row.mensagensPorProcesso, {
      mensagem: mensagemLegado,
      templateName: templateLegado,
    }),
  };
  return sincronizarCamposLegadoMensagem(parsed);
}

let configMemoria: DisparoWhatsappConfig | null = null;

export function obterConfigDisparoWhatsappMemoria(): DisparoWhatsappConfig {
  return configMemoria ?? configPadraoDisparoWhatsapp();
}

export async function hidratarConfigDisparoWhatsappDoPostgres(): Promise<void> {
  const valor = await getAppSetting(CHAVE_APP_SETTING_DISPARO_WHATSAPP);
  configMemoria = parseDisparoWhatsappConfig(valor);
}

export async function salvarConfigDisparoWhatsapp(config: DisparoWhatsappConfig): Promise<DisparoWhatsappConfig> {
  const normalizada = parseDisparoWhatsappConfig(sincronizarCamposLegadoMensagem(config));
  await setAppSetting(CHAVE_APP_SETTING_DISPARO_WHATSAPP, normalizada as Prisma.InputJsonValue);
  configMemoria = normalizada;
  return normalizada;
}