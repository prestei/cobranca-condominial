import { getAppSetting, setAppSetting } from "@/lib/db/repositories/app-setting-repository";
import { FUSO_OPERACIONAL } from "@/lib/datetime/fuso-operacional";

export type ConfigLancamentosMensais = {
  ativo: boolean;
  /** 0 = domingo … 6 = sábado (padrão: segunda). */
  diaSemana: number;
  hora: number;
  destinatarios: string[];
  ultimoEnvioSemanaIso: string;
};

const CHAVE_CONFIG = "lancamentos_mensais";

const PADRAO: ConfigLancamentosMensais = {
  ativo: true,
  diaSemana: 1,
  hora: 8,
  destinatarios: [],
  ultimoEnvioSemanaIso: "",
};

function destinatariosDoAmbiente(): string[] {
  const raw = process.env.LANCAMENTOS_MENSAIS_EMAIL_TO?.trim() ?? "";
  if (!raw) return [];
  return raw
    .split(/[,;]/)
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.includes("@"));
}

function normalizarConfig(valor: unknown): ConfigLancamentosMensais {
  if (!valor || typeof valor !== "object") {
    return { ...PADRAO, destinatarios: destinatariosDoAmbiente() };
  }
  const rec = valor as Record<string, unknown>;
  const dia = Number(rec.diaSemana);
  const hora = Number(rec.hora);
  const destinosRaw = Array.isArray(rec.destinatarios) ? rec.destinatarios : destinatariosDoAmbiente();
  const destinatarios = destinosRaw
    .map((item) => String(item).trim().toLowerCase())
    .filter((item) => item.includes("@"));
  return {
    ativo: rec.ativo !== false,
    diaSemana: Number.isFinite(dia) && dia >= 0 && dia <= 6 ? Math.floor(dia) : PADRAO.diaSemana,
    hora: Number.isFinite(hora) && hora >= 0 && hora <= 23 ? Math.floor(hora) : PADRAO.hora,
    destinatarios: destinatarios.length > 0 ? destinatarios : destinatariosDoAmbiente(),
    ultimoEnvioSemanaIso: typeof rec.ultimoEnvioSemanaIso === "string" ? rec.ultimoEnvioSemanaIso : "",
  };
}

export async function carregarConfigLancamentosMensais(): Promise<ConfigLancamentosMensais> {
  const valor = await getAppSetting(CHAVE_CONFIG);
  return normalizarConfig(valor);
}

export async function salvarConfigLancamentosMensais(patch: Partial<ConfigLancamentosMensais>): Promise<ConfigLancamentosMensais> {
  const atual = await carregarConfigLancamentosMensais();
  const proximo: ConfigLancamentosMensais = {
    ...atual,
    ...patch,
    destinatarios: patch.destinatarios ?? atual.destinatarios,
  };
  await setAppSetting(CHAVE_CONFIG, proximo);
  return proximo;
}

/** Chave ISO da semana (ano + número) no fuso operacional, para evitar envio duplicado. */
export function semanaOperacionalIso(data = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_OPERACIONAL,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(data);
  const y = partes.find((p) => p.type === "year")?.value ?? "0000";
  const m = partes.find((p) => p.type === "month")?.value ?? "01";
  const d = partes.find((p) => p.type === "day")?.value ?? "01";
  const local = new Date(`${y}-${m}-${d}T12:00:00`);
  const inicioAno = new Date(`${y}-01-01T12:00:00`);
  const semana = Math.ceil(((local.getTime() - inicioAno.getTime()) / 86400000 + inicioAno.getDay() + 1) / 7);
  return `${y}-W${String(semana).padStart(2, "0")}`;
}

export function agoraOperacionalPartes(data = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_OPERACIONAL,
    weekday: "short",
    hour: "numeric",
    hour12: false,
  });
  const parts = fmt.formatToParts(data);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hora = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const mapa: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { diaSemana: mapa[weekday] ?? 1, hora };
}

export function deveExecutarEnvioSemanal(config: ConfigLancamentosMensais, agora = new Date()): boolean {
  if (!config.ativo) return false;
  if (config.destinatarios.length === 0) return false;
  const { diaSemana, hora } = agoraOperacionalPartes(agora);
  if (diaSemana !== config.diaSemana) return false;
  if (hora < config.hora) return false;
  const semana = semanaOperacionalIso(agora);
  return config.ultimoEnvioSemanaIso !== semana;
}