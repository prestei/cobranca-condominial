import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import {
  atualizarMinutaPadraoFabrica,
  MinutaServiceError,
  obterMinutaPadraoFabrica,
  parseMinutaInputFromRecord,
} from "@/lib/minutas/service";
import { requestMeta } from "@/lib/cargos/service";

export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "ler");
  if (denied) return denied;

  try {
    const minuta = await obterMinutaPadraoFabrica(session.userId);
    return Response.json({ minuta });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível abrir a minuta padrão." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "editar");
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }
  const parsed = body && typeof body === "object" ? parseMinutaInputFromRecord(body as Record<string, unknown>) : null;
  if (!parsed) {
    return Response.json({ error: "Dados inválidos." }, { status: 400 });
  }

  try {
    const minuta = await atualizarMinutaPadraoFabrica(
      session.userId,
      {
        titulo: parsed.titulo,
        tipo: parsed.tipo,
        conteudoHtml: parsed.conteudoHtml,
        pdfBase64: parsed.pdfBase64,
      },
      requestMeta(request),
    );
    return Response.json({ minuta });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível salvar a minuta padrão." }, { status: 500 });
  }
}