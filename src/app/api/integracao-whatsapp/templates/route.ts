import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import {
  integracaoWhatsappConfigurada,
  listarTemplatesIntegracaoWhatsapp,
} from "@/lib/integracao-whatsapp/client";

export async function GET(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "ler");
  if (denied) return denied;

  if (!integracaoWhatsappConfigurada()) {
    return Response.json({ templates: [], integracaoConfigurada: false });
  }

  const url = new URL(request.url);
  const connectionId =
    url.searchParams.get("connectionId")?.trim() ||
    url.searchParams.get("connection_id")?.trim() ||
    undefined;
  const syncParam = url.searchParams.get("sync");
  const sync = syncParam !== "0" && syncParam !== "false";

  try {
    const templates = await listarTemplatesIntegracaoWhatsapp({ connectionId, sync });
    return Response.json({ templates, integracaoConfigurada: true });
  } catch (error: unknown) {
    const detalhe =
      error instanceof Error && error.message.trim() ? error.message.trim() : "falha_listagem";
    return Response.json({
      templates: [],
      integracaoConfigurada: true,
      erro: "falha_listagem",
      erroDetalhe: detalhe,
    });
  }
}