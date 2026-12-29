import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { requestMeta } from "@/lib/atendimentos/service";
import {
  IntegracaoWhatsappServiceError,
  aprovarEnvioDisparoWhatsapp,
} from "@/lib/integracao-whatsapp/servico-disparo";

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "editar");
  if (denied) return denied;

  let body: { condominioId?: number };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  try {
    const resultado = await aprovarEnvioDisparoWhatsapp(session.userId, requestMeta(request), {
      condominioId:
        typeof body.condominioId === "number" && Number.isFinite(body.condominioId)
          ? body.condominioId
          : undefined,
    });
    return Response.json(resultado);
  } catch (error) {
    if (error instanceof IntegracaoWhatsappServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível aprovar o envio." }, { status: 500 });
  }
}