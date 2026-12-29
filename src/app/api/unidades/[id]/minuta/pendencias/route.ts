import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { MinutaServiceError, obterPendenciasMinutaUnidade } from "@/lib/minutas/service";
import { UnidadeServiceError } from "@/lib/unidades/service";

type RouteContext = { params: Promise<{ id: string }> };

function parseId(raw: string) {
  const id = Number(raw);
  if (!Number.isFinite(id) || id <= 0) return null;
  return id;
}

export async function GET(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const { id: rawId } = await context.params;
  const id = parseId(rawId ?? "");
  if (id === null) {
    return Response.json({ error: "Identificador inválido." }, { status: 400 });
  }

  const url = new URL(request.url);
  const primeiroVencimento = url.searchParams.get("primeiroVencimento") ?? undefined;
  const vencimentoBoletoHonorarios = url.searchParams.get("vencimentoBoletoHonorarios") ?? undefined;
  const opcoes =
    primeiroVencimento || vencimentoBoletoHonorarios
      ? { primeiroVencimento, vencimentoBoletoHonorarios }
      : undefined;

  try {
    const resultado = await obterPendenciasMinutaUnidade(session.userId, id, opcoes);
    return Response.json(resultado);
  } catch (error) {
    if (error instanceof MinutaServiceError || error instanceof UnidadeServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível verificar os dados do termo." }, { status: 500 });
  }
}