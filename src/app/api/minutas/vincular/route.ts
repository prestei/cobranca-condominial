import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { requestMeta } from "@/lib/cargos/service";
import {
  MinutaServiceError,
  parseMinutaInputFromRecord,
  vincularMinutaDocumentoGoogle,
  desvincularMinutaDocumentoGoogle,
} from "@/lib/minutas/service";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const deniedEditar = await requirePermissao(session, "minutas", "editar");
  const deniedCriar = deniedEditar ? await requirePermissao(session, "minutas", "criar") : null;
  if (deniedEditar && deniedCriar) return deniedEditar;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const googleDocumentId =
    typeof record?.googleDocumentId === "string" ? record.googleDocumentId.trim() : "";
  if (!googleDocumentId) {
    return Response.json({ error: "Informe o googleDocumentId." }, { status: 400 });
  }
  const parsed = record ? parseMinutaInputFromRecord(record) : null;
  if (!parsed) {
    return Response.json({ error: "Dados da minuta inválidos." }, { status: 400 });
  }

  try {
    const minuta = await vincularMinutaDocumentoGoogle(
      session.userId,
      googleDocumentId,
      parsed,
      requestMeta(request),
    );
    return Response.json({ minuta });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    registrarErroSistema("api/minutas/vincular", error);
    return Response.json({ error: "Não foi possível salvar a configuração." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "excluir");
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const googleDocumentId = searchParams.get("googleDocumentId")?.trim() ?? "";

  try {
    await desvincularMinutaDocumentoGoogle(session.userId, googleDocumentId, requestMeta(request));
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    registrarErroSistema("api/minutas/vincular", error);
    return Response.json({ error: "Não foi possível desvincular." }, { status: 500 });
  }
}