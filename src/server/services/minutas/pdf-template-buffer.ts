import { readFileSync } from "node:fs";
import path from "node:path";
import type { AgreementMinutaTemplate } from "@prisma/client";

const PDF_REFERENCIA = path.join(process.cwd(), "data/minutas/termo-acordo-modelo-referencia.pdf");

export function arquivoPdfValido(buffer: Buffer): boolean {
  return buffer.byteLength >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
}

export function bufferPdfTemplate(row: Pick<AgreementMinutaTemplate, "templatePdf" | "isDefault">): Buffer | null {
  if (row.templatePdf && row.templatePdf.byteLength > 0) {
    return Buffer.from(row.templatePdf);
  }
  if (row.isDefault) {
    try {
      return readFileSync(PDF_REFERENCIA);
    } catch {
      return null;
    }
  }
  return null;
}