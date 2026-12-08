import type { Prisma } from "@prisma/client";
import { getAppSetting, setAppSetting } from "@/lib/db/repositories/app-setting-repository";

export const CHAVE_APP_SETTING_DISPARO_WHATSAPP = "disparo_whatsapp";

export type DisparoWhatsappConfig = {
  ativo: boolean;
  templateName: string;
  /** Texto do template Meta (único campo na UI); o servidor associa `templateName` ao salvar. */
  mensagem: string;
  languageCode: string;
  variaveisOrdem: string[];
  /** Vazio com `ativo` legado = todos os condomínios elegíveis; com itens = só os listados. */
  condominiosAtivos: number[];
};

export function configPadraoDisparoWhatsapp(): DisparoWhatsappConfig {
  return {
    ativo: false,
    templateName: "",
    mensagem: "",
    languageCode: "pt_BR",
    variaveisOrdem: ["nome", "condominio", "unidade"],
    condominiosAtivos: [],
  };
}

function parseCondominiosAtivos(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const ids = raw
    .map((item) => (typeof item === "number" ? item : Number(item)))
    .filter((id) => Number.isInteger(id) && id > 0);
  return [...new Set(ids)];
}

export function parseDisparoWhatsappConfig(raw: unknown): DisparoWhatsappConfig {
  const base = configPadraoDisparoWhatsapp();
  if (!raw || typeof raw !== "object") return base;
  const row = raw as Record<string, unknown>;
  const ordem = row.variaveisOrdem;
  return {
    ativo: row.ativo === true,
    templateName: typeof row.templateName === "string" ? row.templateName.trim() : base.templateName,
    mensagem: typeof row.mensagem === "string" ? row.mensagem : base.mensagem,
    languageCode:
      typeof row.languageCode === "string" && row.languageCode.trim()
        ? row.languageCode.trim()
        : base.languageCode,
    variaveisOrdem: Array.isArray(ordem)
      ? ordem.map((item) => String(item).trim()).filter(Boolean)
      : base.variaveisOrdem,
    condominiosAtivos: parseCondominiosAtivos(row.condominiosAtivos),
  };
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
  const normalizada = parseDisparoWhatsappConfig(config);
  await setAppSetting(CHAVE_APP_SETTING_DISPARO_WHATSAPP, normalizada as Prisma.InputJsonValue);
  configMemoria = normalizada;
  return normalizada;
}