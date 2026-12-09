import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { baixarMinutaPropostaPdf, MinutaServiceError } from "@/lib/minutas/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const primeiroVencimento = searchParams.get("primeiroVencimento") ?? undefined;

  try {
    const { bytes, nomeArquivo } = await baixarMinutaPropostaPdf(session.userId, id, { primeiroVencimento });
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${nomeArquivo.replace(/"/g, "")}"`,
        "Cache-Control": "no-store",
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