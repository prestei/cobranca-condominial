export function extrairIdGoogleDocumento(valor: string): string | null {
  const texto = valor.trim();
  if (!texto) return null;
  const daUrl = /\/document\/d\/([a-zA-Z0-9_-]+)/.exec(texto);
  if (daUrl?.[1]) return daUrl[1];
  if (/^[a-zA-Z0-9_-]{10,}$/.test(texto)) return texto;
  return null;
}

export function urlEditarGoogleDocumento(documentId: string): string {
  return `https://docs.google.com/document/d/${documentId}/edit`;
}

export function urlExportarGoogleDocumento(
  documentId: string,
  formato: "docx" | "pdf",
): string {
  return `https://docs.google.com/document/d/${documentId}/export?format=${formato}`;
}