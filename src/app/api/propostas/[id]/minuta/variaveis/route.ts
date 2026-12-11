import { parsePropostaNegociacaoId } from "@/lib/api/parse-proposta-id";
import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { tokenMinutaScriptValido } from "@/lib/auth/minuta-script-token";
import {
  MinutaServiceError,
  obterVariaveisMinutaProposta,
  obterVariaveisMinutaPropostaScript,
} from "@/lib/minutas/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { id: rawId } = await context.params;
  const id = parsePropostaNegociacaoId(rawId ?? "");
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
    if (tokenMinutaScriptValido(request)) {
      const resultado = await obterVariaveisMinutaPropostaScript(id, opcoes);
      return Response.json(resultado);
    }

    const session = await requireSession();
    if (isErrorResponse(session)) return session;

    const resultado = await obterVariaveisMinutaProposta(session.userId, id, opcoes);
    return Response.json(resultado);
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível carregar os dados do termo." }, { status: 500 });
  }
}