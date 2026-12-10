import type { Debito } from "@/data/catalogo";

type CacheEntry = { at: number; condominioKey: string; data: Debito[] };

const cache = new Map<number, CacheEntry>();
const TTL_MS = 8_000;

export function condominioKeyFromIds(ids: Iterable<number>): string {
  return [...ids].sort((a, b) => a - b).join(",");
}

export function getCachedScopedDebts(userId: number, condominioKey: string): Debito[] | null {
  const entry = cache.get(userId);
  if (!entry || entry.condominioKey !== condominioKey) return null;
  if (Date.now() - entry.at > TTL_MS) return null;
  return entry.data;
}

export function setCachedScopedDebts(userId: number, condominioKey: string, data: Debito[]): void {
  cache.set(userId, { at: Date.now(), condominioKey, data });
}

export function invalidateScopedDebtsCache(): void {
  cache.clear();
}

export function resetScopedDebtsCacheForTests(): void {
  cache.clear();
}