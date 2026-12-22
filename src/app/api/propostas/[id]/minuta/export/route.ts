import { parsePropostaNegociacaoId } from "@/lib/api/parse-proposta-id";
import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { MinutaServiceError, obterExportMinutaProposta, type MinutaDownloadFormato } from "@/lib/minutas/service";
import { registrarErroSistema } from "@/server/lib/log-sistema";
import { respostaErroInternoApi } from "@/server/lib/resposta-erro-api";

type RouteContext = { params: Promise<{ id: string }> };

/** Apps Script: cópia + preenchimento; retorna link `…/export?format=` do Google Docs. */
export const maxDuration = 300;

export async function GET(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const { id: rawId } = await context.params;
  const id = parsePropostaNegociacaoId(rawId ?? "");
  if (id === null) {
    return Response.json({ error: "Identificador inválido." }, { status: 400 });
  }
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
      registrarErroSistema("api/minuta/export", error, `resposta usuario status=${error.status}`);
      return Response.json({ error: error.message }, { status: error.status });
    }
    return respostaErroInternoApi("api/minuta/export", error, {
      mensagemPadrao: "Não foi possível gerar o termo.",
    });
  }
}