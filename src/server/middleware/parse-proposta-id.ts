export function parsePropostaNegociacaoId(raw: string): number | null {
  const id = Number(raw.trim());
  if (!Number.isFinite(id) || !Number.isInteger(id) || id <= 0) return null;
  return id;
}