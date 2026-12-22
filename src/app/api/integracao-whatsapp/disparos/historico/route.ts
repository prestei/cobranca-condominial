import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { listarHistoricoEnvioDisparoWhatsapp } from "@/lib/integracao-whatsapp/servico-disparo";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "ler");
  if (denied) return denied;

  const url = new URL(request.url);
  const limitRaw = Number(url.searchParams.get("limit") ?? "");
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : undefined;

  try {
    const itens = await listarHistoricoEnvioDisparoWhatsapp(limit, session.userId);
    return Response.json({ itens });
  } catch (error) {
    registrarErroSistema("api/whatsapp-disparos/historico", error);
    return Response.json(
      { error: "Não foi possível carregar o histórico de envios." },
      { status: 500 },
    );
  }
}