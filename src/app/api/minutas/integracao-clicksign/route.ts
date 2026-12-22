import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { MinutaServiceError } from "@/lib/minutas/service-listar";
import {
  IntegracaoClicksignError,
  obterStatusIntegracaoClicksign,
  removerIntegracaoClicksign,
  salvarIntegracaoClicksign,
  type ClicksignAmbiente,
} from "@/lib/minutas/integracao-clicksign";

function parseAmbiente(valor: unknown): ClicksignAmbiente | null {
  return valor === "producao" || valor === "sandbox" ? valor : null;
}

export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "ler");
  if (denied) return denied;

  try {
    const integracao = await obterStatusIntegracaoClicksign(session.userId);
    return Response.json({ integracao });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("[GET /api/minutas/integracao-clicksign]", error);
    return Response.json({ error: "Não foi possível consultar a integração." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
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

  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const ambiente = parseAmbiente(record?.ambiente);
  if (!ambiente) {
    return Response.json({ error: "Informe o ambiente (sandbox ou producao)." }, { status: 400 });
  }

  const accessToken = typeof record?.accessToken === "string" ? record.accessToken : undefined;
  const validar = record?.validar !== false;

  try {
    const integracao = await salvarIntegracaoClicksign(session.userId, {
      ambiente,
      accessToken,
      validar,
    });
    return Response.json({ integracao });
  } catch (error) {
    if (error instanceof IntegracaoClicksignError) {
      return Response.json({ error: error.message, code: error.code }, { status: error.status });
    }
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("[PUT /api/minutas/integracao-clicksign]", error);
    return Response.json({ error: "Não foi possível salvar a integração." }, { status: 500 });
  }
}

export async function DELETE() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "editar");
  if (denied) return denied;

  try {
    const integracao = await removerIntegracaoClicksign(session.userId);
    return Response.json({ integracao });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("[DELETE /api/minutas/integracao-clicksign]", error);
    return Response.json({ error: "Não foi possível remover a integração." }, { status: 500 });
  }
}