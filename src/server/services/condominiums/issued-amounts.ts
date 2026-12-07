import type { Condominio } from "@/data/catalogo";

const YEAR_MONTH = /^\d{4}-\d{2}$/;

/** Extrai `YYYY-MM` de uma data ISO `AAAA-MM-DD`. */
export function yearMonthFromIso(iso: string | undefined | null): string | undefined {
  const value = iso?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  return value.slice(0, 7);
}

export function isYearMonth(value: string | undefined | null): value is string {
  return YEAR_MONTH.test(value?.trim() ?? "");
}

/** Aceita `150000.00` ou `150.000,00`. Vazio limpa o mês. */
export function parseIssuedAmountInput(raw: string | undefined | null):
  | { ok: true; value: number | null }
  | { ok: false; message: string } {
  const text = raw?.trim() ?? "";
  if (!text) return { ok: true, value: null };
  const normalized = text.includes(",")
    ? text.replace(/\./g, "").replace(",", ".")
    : text.replace(/\s/g, "");
  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount < 0) {
    return { ok: false, message: "Informe um valor emitido maior ou igual a zero." };
  }
  return { ok: true, value: amount };
}

export function formatIssuedAmount(amount: number): string {
  return amount.toFixed(2);
}

export function issuedAmountsOf(condominium: Pick<Condominio, "issuedAmountsByMonth"> | null | undefined): Record<string, string> {
  return { ...(condominium?.issuedAmountsByMonth ?? {}) };
}

export function issuedAmountForMonth(
  condominium: Pick<Condominio, "issuedAmountsByMonth"> | null | undefined,
  yearMonth: string,
): number | null {
  if (!isYearMonth(yearMonth)) return null;
  const raw = issuedAmountsOf(condominium)[yearMonth];
  if (raw == null || raw === "") return null;
  const amount = Number(raw);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export function parseIssuedAmountsJson(raw: string | null | undefined): Record<string, string> {
  if (!raw?.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return normalizeIssuedAmounts(parsed);
  } catch {
    return {};
  }
}

export function serializeIssuedAmountsJson(amounts: Record<string, string> | undefined): string | null {
  const normalized = normalizeIssuedAmounts(amounts);
  return Object.keys(normalized).length > 0 ? JSON.stringify(normalized) : null;
}

export function normalizeIssuedAmounts(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isYearMonth(key)) continue;
    const parsed = parseIssuedAmountInput(typeof value === "number" ? String(value) : String(value ?? ""));
    if (!parsed.ok || parsed.value == null) continue;
    result[key] = formatIssuedAmount(parsed.value);
  }
  return result;
}

export function mergeIssuedAmount(
  current: Record<string, string> | undefined,
  yearMonth: string,
  amount: number | null,
): Record<string, string> {
  const next = { ...normalizeIssuedAmounts(current) };
  if (!isYearMonth(yearMonth)) return next;
  if (amount == null) {
    delete next[yearMonth];
    return next;
  }
  next[yearMonth] = formatIssuedAmount(amount);
  return next;
}

export type ResultadoSyncCondominios = { ok: true } | { ok: false; error: string };

/** Garante que a lista de condomínios no servidor está acessível (sem catálogo em memória). */
export async function garantirCondominiosPersistidosNoServidor(): Promise<ResultadoSyncCondominios> {
  const response = await fetch("/api/condominios", { credentials: "same-origin" });
  if (!response.ok) {
    return { ok: false, error: "Não foi possível carregar os condomínios do servidor." };
  }
  return { ok: true };
}
