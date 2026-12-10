import type { PropostaNegociacao } from "@/data/catalogo";
import {
  urlEditarGoogleDocumento,
  urlExportarGoogleDocumento,
} from "@/lib/minutas/google-document";
export type MinutaDownloadFormato = "docx" | "pdf";

export type MinutaExportLinks = {
  exportUrl: string;
  editUrl: string;
  fileName: string;
  documentId: string;
  /** Termo reutilizado do Drive (sem chamar o Apps Script). */
  emCache?: boolean;
  /** Apps Script antigo: baixar via GET …/minuta/download (arquivo na resposta). */
  usarDownloadArquivo?: boolean;
  avisoScriptDesatualizado?: string;
};

export function cacheMinutaAindaValida(proposta: PropostaNegociacao): boolean {
  const documentId = proposta.minutaGoogleDocumentId?.trim();
  const geradoEm = proposta.minutaGoogleDocumentEm?.trim();
  if (!documentId || !geradoEm) return false;
  const ref = proposta.acordoConfirmadoEm?.trim() || proposta.criadoEm?.trim();
  if (!ref) return true;
  return geradoEm >= ref;
}

export function montarLinksExportMinuta(
  documentId: string,
  propostaId: string,
  formato: MinutaDownloadFormato,
  tituloBase?: string,
): MinutaExportLinks {
  const titulo = tituloBase?.trim() || `termo-acordo-${propostaId.slice(0, 8)}`;
  const ext = formato === "pdf" ? ".pdf" : ".docx";
  const fileName = titulo.toLowerCase().endsWith(ext) ? titulo : `${titulo}${ext}`;
  return {
    documentId,
    exportUrl: urlExportarGoogleDocumento(documentId, formato),
    editUrl: urlEditarGoogleDocumento(documentId),
    fileName,
    emCache: true,
  };
}