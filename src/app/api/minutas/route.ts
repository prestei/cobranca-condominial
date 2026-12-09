import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { listarMinutas, MinutaServiceError } from "@/lib/minutas/service";

export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "ler");
  if (denied) return denied;

  try {
    const minutas = await listarMinutas(session.userId);
    return Response.json({ minutas });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("[GET /api/minutas]", error);
    return Response.json({ error: "Não foi possível listar as minutas." }, { status: 500 });
  }
}
