import { registrarErroSistema } from "@/server/lib/log-sistema";
import { MinutaServiceError } from "@/lib/minutas/modelo";

export const MENSAGEM_ERRO_PDF_MINUTA_USUARIO =
  "Não foi possível gerar o PDF. Tente novamente em instantes ou baixe em DOCX.";

export function lancarErroPdfMinutaUsuario(detalheInterno: string, status = 502): never {
  registrarErroSistema("minutas/pdf", new Error(detalheInterno), detalheInterno);
  throw new MinutaServiceError(MENSAGEM_ERRO_PDF_MINUTA_USUARIO, status);
}