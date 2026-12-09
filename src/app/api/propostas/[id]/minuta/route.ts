import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { requestMeta } from "@/lib/cargos/service";
import {
  gerarMinutaParaProposta,
  MinutaServiceError,
  salvarMinutaProposta,
} from "@/lib/minutas/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const { id } = await context.params;
  const url = new URL(request.url);
  const primeiroVencimento = url.searchParams.get("primeiroVencimento") ?? undefined;

  try {
    const resultado = await gerarMinutaParaProposta(session.userId, id, { primeiroVencimento });
    return Response.json(resultado);
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível gerar a minuta." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }
  const pdfBase64 =
    body && typeof body === "object" && typeof (body as Record<string, unknown>).pdfBase64 === "string"
      ? (body as Record<string, unknown>).pdfBase64
      : null;
  if (pdfBase64 == null) {
    return Response.json({ error: "Informe o PDF da minuta." }, { status: 400 });
  }

  try {
    const salvo = await salvarMinutaProposta(session.userId, id, pdfBase64, requestMeta(request));
    return Response.json({ pdfBase64: salvo });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível salvar a minuta." }, { status: 500 });
  }
}