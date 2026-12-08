import type { Prisma } from "@prisma/client";
import { getAppSetting, setAppSetting } from "@/lib/db/repositories/app-setting-repository";

export const CHAVE_APP_SETTING_DISPARO_WHATSAPP = "disparo_whatsapp";

export type DisparoWhatsappConfig = {
  ativo: boolean;
  templateName: string;
  languageCode: string;
  variaveisOrdem: string[];
};

export function configPadraoDisparoWhatsapp(): DisparoWhatsappConfig {
  return {
    ativo: false,
    templateName: "",
    languageCode: "pt_BR",
    variaveisOrdem: ["nome", "condominio", "unidade"],
  };
}

export function parseDisparoWhatsappConfig(raw: unknown): DisparoWhatsappConfig {
  const base = configPadraoDisparoWhatsapp();
  if (!raw || typeof raw !== "object") return base;
  const row = raw as Record<string, unknown>;
  const ordem = row.variaveisOrdem;
  return {
    ativo: row.ativo === true,
    templateName: typeof row.templateName === "string" ? row.templateName.trim() : base.templateName,
    languageCode:
      typeof row.languageCode === "string" && row.languageCode.trim()
        ? row.languageCode.trim()
        : base.languageCode,
    variaveisOrdem: Array.isArray(ordem)
      ? ordem.map((item) => String(item).trim()).filter(Boolean)
      : base.variaveisOrdem,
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