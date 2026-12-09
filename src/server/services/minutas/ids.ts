/** ID fixo da minuta padrão de fábrica (único registro no seed da migration inicial). */
export const MINUTA_PADRAO_FABRICA_ID = "c3d4e5f6-7a8b-4c9d-8e1f-2a3b4c5d6e7f";

/** Identificador legado — redirecionar para `/minutas/padrao/editar`. */
export const MINUTA_PADRAO_ID_LEGADO = "seed-minuta-padrao-termo-extrajudicial";

export function idMinutaEhPadraoFabrica(id: string): boolean {
  return id === MINUTA_PADRAO_FABRICA_ID || id === MINUTA_PADRAO_ID_LEGADO;
}