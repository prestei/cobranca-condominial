import "server-only";

import type { AgreementMinutaTemplate } from "@prisma/client";
import { gravarPdfNoModelo } from "@/lib/minutas/gravar-pdf-modelo";
import { bufferPdfTemplate } from "@/lib/minutas/pdf-template-buffer";

/** Lê o PDF do modelo; tenta gravar na minuta padrão, mas ainda devolve o arquivo do disco se o banco falhar. */
export async function lerOuPersistirPdfMinuta(row: AgreementMinutaTemplate): Promise<Buffer | null> {
  if (row.templatePdf && row.templatePdf.byteLength > 0) {
    return Buffer.from(row.templatePdf);
  }
  const arquivo = bufferPdfTemplate(row);
  if (!arquivo) return null;
  if (row.isDefault) {
    try {
      await gravarPdfNoModelo(row.id, arquivo);
    } catch (error) {
      console.error("[minutas] Não foi possível gravar o PDF padrão no banco; usando arquivo local.", error);
    }
  }
  return arquivo;
}