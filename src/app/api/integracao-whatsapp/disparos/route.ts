import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { obterPainelDisparoWhatsapp } from "@/lib/integracao-whatsapp/servico-disparo";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "ler");
  if (denied) return denied;

  try {
    const painel = await obterPainelDisparoWhatsapp({ usuarioId: session.userId });
    return Response.json(painel);
  } catch (error) {
    registrarErroSistema("api/whatsapp-disparos", error);
    return Response.json(
      { error: "Não foi possível carregar o painel de disparos." },
      { status: 500 },
    );
  }
}