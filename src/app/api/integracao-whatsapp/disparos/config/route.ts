import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { requestMeta } from "@/lib/atendimentos/service";
import {
  atualizarConfigDisparoWhatsapp,
  IntegracaoWhatsappServiceError,
} from "@/lib/integracao-whatsapp/servico-disparo";

export async function PATCH(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "editar");
  if (denied) return denied;

  let body: {
    ativo?: boolean;
    templateName?: string;
    mensagem?: string;
    languageCode?: string;
    variaveisOrdem?: string[];
    condominiosAtivos?: number[];
    conexoesPorCondominio?: Record<string, string>;
    processoMensagemAtivo?: string;
    processoEdicaoMensagem?: string;
    conexaoEdicaoMensagem?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  try {
    const config = await atualizarConfigDisparoWhatsapp(body, {
      usuarioId: session.userId,
      meta: requestMeta(request),
    });
    return Response.json({ config });
  } catch (error) {
    if (error instanceof IntegracaoWhatsappServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}