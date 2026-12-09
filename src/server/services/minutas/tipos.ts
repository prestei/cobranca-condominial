export const TIPOS_MINUTA = [
  {
    id: "termo_acordo_extrajudicial",
    label: "Termo de acordo extrajudicial",
  },
] as const;

export type TipoMinutaId = (typeof TIPOS_MINUTA)[number]["id"];

export type MinutaTemplate = {
  id: string;
  titulo: string;
  tipo: TipoMinutaId | string;
  googleDocumentId: string | null;
  urlGoogleDocs: string | null;
  padrao: boolean;
  condominioIds: number[];
  criadoEm: string;
  atualizadoEm: string;
  criadoPorId: number | null;
};

export function rotuloTipoMinuta(tipo: string): string {
  const item = TIPOS_MINUTA.find((t) => t.id === tipo);
  return item?.label ?? tipo;
}

export function tipoMinutaValido(tipo: string): boolean {
  return TIPOS_MINUTA.some((t) => t.id === tipo);
}