import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { requestMeta } from "@/lib/atendimentos/service";
import { cancelarLoteDisparoWhatsapp, obterPainelDisparoWhatsapp } from "@/lib/integracao-whatsapp/servico-disparo";

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "editar");
  if (denied) return denied;

  await cancelarLoteDisparoWhatsapp({
    usuarioId: session.userId,
    meta: requestMeta(request),
  });
  const painel = await obterPainelDisparoWhatsapp({
    agendarManutencao: false,
    usuarioId: session.userId,
  });
  return Response.json(painel);
}