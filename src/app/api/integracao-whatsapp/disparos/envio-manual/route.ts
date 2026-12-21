import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { requestMeta } from "@/lib/atendimentos/service";
import {
  IntegracaoWhatsappServiceError,
  registrarEnvioManualDisparoWhatsapp,
} from "@/lib/integracao-whatsapp/servico-disparo";

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "editar");
  if (denied) return denied;

  let body: { id?: number; telefone?: string; confirmado?: boolean };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  const itemId = typeof body.id === "number" ? body.id : Number(body.id);
  try {
    const painel = await registrarEnvioManualDisparoWhatsapp(itemId, {
      telefone: typeof body.telefone === "string" ? body.telefone : undefined,
      usuarioId: session.userId,
      confirmado: body.confirmado === true,
      meta: requestMeta(request),
    });
    return Response.json(painel);
  } catch (error) {
    if (error instanceof IntegracaoWhatsappServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível registrar o envio manual." }, { status: 500 });
  }
}
