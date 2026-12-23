import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import {
  IntegracaoWhatsappServiceError,
  obterDetalheTecnicoHistoricoEnvioDisparoWhatsapp,
} from "@/lib/integracao-whatsapp/servico-disparo";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "ler");
  if (denied) return denied;

  const url = new URL(request.url);
  const historicoIdRaw = Number(url.searchParams.get("historicoId") ?? "");
  const itemIdRaw = url.searchParams.get("itemId");
  const itemId =
    itemIdRaw == null || itemIdRaw === ""
      ? null
      : Number(itemIdRaw);

  try {
    const detalhe = await obterDetalheTecnicoHistoricoEnvioDisparoWhatsapp({
      usuarioId: session.userId,
      historicoId: historicoIdRaw,
      itemId: Number.isFinite(itemId) && itemId! > 0 ? itemId : null,
    });
    return Response.json(detalhe);
  } catch (error) {
    if (error instanceof IntegracaoWhatsappServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    registrarErroSistema("api/whatsapp-disparos/historico/detalhe", error);
    return Response.json(
      { error: "Não foi possível carregar os detalhes técnicos do envio." },
      { status: 500 },
    );
  }
}