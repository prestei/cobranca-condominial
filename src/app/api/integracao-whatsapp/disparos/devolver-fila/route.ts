import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { requestMeta } from "@/lib/atendimentos/service";
import {
  IntegracaoWhatsappServiceError,
  devolverFalhaDisparoParaFilaWhatsapp,
} from "@/lib/integracao-whatsapp/servico-disparo";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "editar");
  if (denied) return denied;

  let body: { id?: number };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  const itemId = typeof body.id === "number" ? body.id : Number(body.id);
  try {
    const painel = await devolverFalhaDisparoParaFilaWhatsapp(itemId, {
      usuarioId: session.userId,
      meta: requestMeta(request),
    });
    return Response.json(painel);
  } catch (error) {
    if (error instanceof IntegracaoWhatsappServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    registrarErroSistema("api/whatsapp-disparos/devolver-fila", error);
    return Response.json(
      { error: "Não foi possível devolver o item à fila de espera." },
      { status: 500 },
    );
  }
}