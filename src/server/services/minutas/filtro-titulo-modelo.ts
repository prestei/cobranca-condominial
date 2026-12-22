/** Modelos listados em Minutas: nome do Doc começa com "minuta" (ex.: minuta-oficial). */
export function tituloEhModeloMinutaListavel(titulo: string): boolean {
  return /^minuta/i.test(titulo.trim());
}