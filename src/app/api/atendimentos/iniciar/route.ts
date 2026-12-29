import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import {
  AtendimentoServiceError,
  iniciarAtendimentoOperacional,
  requestMeta,
} from "@/lib/atendimentos/service";

function parseBody(body: unknown): { unidadeId: number; condominioId: number } | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  const unidadeId = Number(record.unidadeId);
  const condominioId = Number(record.condominioId);
  if (!Number.isFinite(unidadeId) || unidadeId <= 0) return null;
  if (!Number.isFinite(condominioId) || condominioId <= 0) return null;
  return { unidadeId, condominioId };
}

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "atendimentos", "criar");
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const input = parseBody(body);
  if (!input) {
    return Response.json({ error: "Informe unidade e condomínio válidos." }, { status: 400 });
  }

  try {
    const resultado = await iniciarAtendimentoOperacional(session.userId, input, requestMeta(request));
    return Response.json({ ok: true, ...resultado });
  } catch (error) {
    if (error instanceof AtendimentoServiceError) {
      return Response.json(
        { error: error.message, detalhes: error.detalhes },
        { status: error.status },
      );
    }
    return Response.json({ error: "Não foi possível iniciar o atendimento." }, { status: 500 });
  }
}