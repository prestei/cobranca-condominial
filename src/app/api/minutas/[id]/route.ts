import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import {
  atualizarMinuta,
  excluirMinuta,
  MinutaServiceError,
  obterMinuta,
  parseMinutaInputFromRecord,
} from "@/lib/minutas/service";
import { requestMeta } from "@/lib/cargos/service";

function parseBody(body: unknown) {
  if (!body || typeof body !== "object") return null;
  return parseMinutaInputFromRecord(body as Record<string, unknown>);
}

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "ler");
  if (denied) return denied;

  const { id } = await context.params;
  try {
    const minuta = await obterMinuta(session.userId, id);
    return Response.json({ minuta });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível carregar a minuta." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "editar");
  if (denied) return denied;

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }
  const parsed = parseBody(body);
  if (!parsed) {
    return Response.json({ error: "Dados da minuta inválidos." }, { status: 400 });
  }

  try {
    const minuta = await atualizarMinuta(session.userId, id, parsed, requestMeta(request));
    return Response.json({ minuta });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível atualizar a minuta." }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "excluir");
  if (denied) return denied;

  const { id } = await context.params;
  try {
    await excluirMinuta(session.userId, id, requestMeta(request));
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível excluir a minuta." }, { status: 500 });
  }
}