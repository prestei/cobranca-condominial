import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { MinutaServiceError, obterExportMinutaProposta, type MinutaDownloadFormato } from "@/lib/minutas/service";

type RouteContext = { params: Promise<{ id: string }> };

/** Apps Script: cópia + preenchimento; retorna link `…/export?format=` do Google Docs. */
export const maxDuration = 60;

export async function GET(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const primeiroVencimento = searchParams.get("primeiroVencimento") ?? undefined;
  const vencimentoBoletoHonorarios = searchParams.get("vencimentoBoletoHonorarios") ?? undefined;
  const formatoParam = searchParams.get("formato")?.trim().toLowerCase();
  const formato: MinutaDownloadFormato = formatoParam === "pdf" ? "pdf" : "docx";
  const regenerar = ["1", "true", "sim"].includes(searchParams.get("regenerar")?.trim().toLowerCase() ?? "");

  try {
    const links = await obterExportMinutaProposta(session.userId, id, {
      primeiroVencimento,
      vencimentoBoletoHonorarios,
      formato,
      regenerar,
    });
    return Response.json(links);
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("[GET /api/propostas/[id]/minuta/export]", error);
    return Response.json({ error: "Não foi possível gerar o termo." }, { status: 500 });
  }
}