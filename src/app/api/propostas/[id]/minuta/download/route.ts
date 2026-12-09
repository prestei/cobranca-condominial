import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { obterPdfMinutaProposta, MinutaServiceError } from "@/lib/minutas/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const { id } = await context.params;
  const url = new URL(request.url);
  const usarSalva = url.searchParams.get("salva") === "1";
  const primeiroVencimento = url.searchParams.get("primeiroVencimento") ?? undefined;

  try {
    const { buffer, nomeArquivo } = await obterPdfMinutaProposta(session.userId, id, {
      usarSalva,
      primeiroVencimento,
    });
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${nomeArquivo}"`,
      },
    });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível baixar a minuta." }, { status: 500 });
  }
}