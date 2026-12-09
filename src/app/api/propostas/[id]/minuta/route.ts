import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { consultarMinutaProposta, MinutaServiceError } from "@/lib/minutas/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const { id } = await context.params;

  try {
    const resultado = await consultarMinutaProposta(session.userId, id);
    return Response.json(resultado);
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível consultar a minuta." }, { status: 500 });
  }
}