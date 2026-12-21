import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { cancelarLoteDisparoWhatsapp, obterPainelDisparoWhatsapp } from "@/lib/integracao-whatsapp/servico-disparo";

export async function POST() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "editar");
  if (denied) return denied;

  await cancelarLoteDisparoWhatsapp();
  const painel = await obterPainelDisparoWhatsapp({
    agendarManutencao: false,
    usuarioId: session.userId,
  });
  return Response.json(painel);
}