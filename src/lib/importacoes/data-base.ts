/** Aceita somente `AAAA-MM-DD`. */
export function isoDataBaseValida(value: string | undefined | null): string | undefined {
  const iso = value?.trim() ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : undefined;
}
