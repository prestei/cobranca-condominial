export function parseCondominioIdsJson(raw: string | null | undefined): number[] {
  if (!raw?.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.map((item) => Number(item)).filter((id) => Number.isInteger(id) && id > 0))];
  } catch {
    return [];
  }
}

export function serializarCondominioIds(ids: number[]): string | null {
  const unicos = [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))].sort((a, b) => a - b);
  return unicos.length > 0 ? JSON.stringify(unicos) : null;
}