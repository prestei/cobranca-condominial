import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { listarGoogleDocsModelosMinuta, MinutaServiceError } from "@/lib/minutas/service";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export async function GET(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "ler");
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const busca = searchParams.get("busca")?.trim() ?? "";
  const limiteParam = searchParams.get("limite");
  const limite = limiteParam ? Number(limiteParam) : undefined;

  try {
    const documentos = await listarGoogleDocsModelosMinuta(session.userId, {
      busca: busca || undefined,
      limite: limite != null && !Number.isNaN(limite) ? limite : undefined,
    });
    return Response.json({ documentos });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    registrarErroSistema("api/minutas/google-docs", error);
    return Response.json({ error: "Não foi possível listar os documentos no Google Drive." }, { status: 500 });
  }
}