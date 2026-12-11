import { parsePropostaNegociacaoId } from "@/lib/api/parse-proposta-id";
import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { MinutaServiceError, processarDownloadMinutaProposta, type MinutaDownloadFormato } from "@/lib/minutas/service";

type RouteContext = { params: Promise<{ id: string }> };

/** Redireciona para docs.google.com/export (arquivo não transita pelo servidor). */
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
    const resultado = await processarDownloadMinutaProposta(session.userId, id, {
      primeiroVencimento,
      vencimentoBoletoHonorarios,
      formato,
      regenerar,
    });
    if (resultado.modo === "google") {
      return Response.redirect(resultado.links.exportUrl, 302);
    }
    const arquivo = resultado.arquivo;
    return new Response(arquivo.bytes, {
      status: 200,
      headers: {
        "Content-Type": arquivo.contentType,
        "Content-Disposition": `attachment; filename="${arquivo.nomeArquivo.replace(/"/g, "")}"`,
        "Cache-Control": "no-store",
        ...(arquivo.avisoScriptDesatualizado
          ? { "X-Minuta-Aviso": encodeURIComponent(arquivo.avisoScriptDesatualizado) }
          : {}),
      },
    });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("[GET /api/propostas/[id]/minuta/download]", error);
    return Response.json({ error: "Não foi possível gerar o termo." }, { status: 500 });
  }
}