import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { MinutaServiceError, obterPdfMinutaModelo } from "@/lib/minutas/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "ler");
  if (denied) return denied;

  const { id } = await context.params;
  try {
    const buffer = await obterPdfMinutaModelo(session.userId, id);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="minuta-modelo.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível abrir o PDF." }, { status: 500 });
  }
}