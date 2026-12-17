import { parsePropostaNegociacaoId } from "@/lib/api/parse-proposta-id";
import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { requirePropostaOperarEtapa } from "@/lib/api/require-proposta-auth";
import { PropostaNegociacaoServiceError, requestMeta } from "@/lib/negociacoes/service";
import { completarEtapaAcordo } from "@/lib/negociacoes/pipeline";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePropostaOperarEtapa(session);
  if (denied) return denied;

  const { id: rawId } = await context.params;
  const id = parsePropostaNegociacaoId(rawId ?? "");
  if (id === null) {
    return Response.json({ error: "Identificador inválido." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const step = body && typeof body === "object" && "step" in body ? String((body as { step?: unknown }).step ?? "") : "";
  if (!step.trim()) {
    return Response.json({ error: "Informe a etapa a concluir." }, { status: 400 });
  }

  try {
    const proposta = await completarEtapaAcordo(session.userId, id, step, requestMeta(request));
    return Response.json({ proposta });
  } catch (error) {
    if (error instanceof PropostaNegociacaoServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível registrar a etapa." }, { status: 500 });
  }
}
