import { getAppSetting, setAppSetting } from "@/lib/db/repositories/app-setting-repository";
import { agoraOperacionalPartes } from "@/lib/relatorios/lancamentos-mensais/config";
import { FUSO_OPERACIONAL } from "@/lib/datetime/fuso-operacional";

export type ConfigBackupBanco = {
  ativo: boolean;
  hora: number;
  destinatarios: string[];
  ultimoBackupDiaIso: string;
};

const CHAVE_CONFIG = "backup_banco";

const PADRAO: ConfigBackupBanco = {
  ativo: true,
  hora: 19,
  destinatarios: [],
  ultimoBackupDiaIso: "",
};

function destinatariosDoAmbiente(): string[] {
  const raw = process.env.BACKUP_BANCO_EMAIL_TO?.trim() ?? "contato@prestei.com";
  return raw
    .split(/[,;]/)
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.includes("@"));
}

function normalizarConfig(valor: unknown): ConfigBackupBanco {
  if (!valor || typeof valor !== "object") {
    return { ...PADRAO, destinatarios: destinatariosDoAmbiente() };
  }
  const rec = valor as Record<string, unknown>;
  const hora = Number(rec.hora);
  const destinosRaw = Array.isArray(rec.destinatarios) ? rec.destinatarios : destinatariosDoAmbiente();
  const destinatarios = destinosRaw
    .map((item) => String(item).trim().toLowerCase())
    .filter((item) => item.includes("@"));
  return {
    ativo: rec.ativo !== false,
    hora: Number.isFinite(hora) && hora >= 0 && hora <= 23 ? Math.floor(hora) : PADRAO.hora,
    destinatarios: destinatarios.length > 0 ? destinatarios : destinatariosDoAmbiente(),
    ultimoBackupDiaIso: typeof rec.ultimoBackupDiaIso === "string" ? rec.ultimoBackupDiaIso : "",
  };
}

export async function carregarConfigBackupBanco(): Promise<ConfigBackupBanco> {
  const valor = await getAppSetting(CHAVE_CONFIG);
  return normalizarConfig(valor);
}

export async function salvarConfigBackupBanco(patch: Partial<ConfigBackupBanco>): Promise<ConfigBackupBanco> {
  const atual = await carregarConfigBackupBanco();
  const proximo: ConfigBackupBanco = {
    ...atual,
    ...patch,
    destinatarios: patch.destinatarios ?? atual.destinatarios,
  };
  await setAppSetting(CHAVE_CONFIG, proximo);
  return proximo;
}

/** Data YYYY-MM-DD no fuso operacional. */
export function diaOperacionalIso(data = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_OPERACIONAL,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(data);
  const y = partes.find((p) => p.type === "year")?.value ?? "0000";
  const m = partes.find((p) => p.type === "month")?.value ?? "01";
  const d = partes.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function deveExecutarBackupDiario(config: ConfigBackupBanco, agora = new Date()): boolean {
  if (!config.ativo) return false;
  if (config.destinatarios.length === 0) return false;
  const { hora } = agoraOperacionalPartes(agora);
  if (hora < config.hora) return false;
  const dia = diaOperacionalIso(agora);
  return config.ultimoBackupDiaIso !== dia;
}