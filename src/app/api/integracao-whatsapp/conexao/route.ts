import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import {
  consultarConexaoIntegracaoWhatsapp,
  integracaoWhatsappConfigurada,
} from "@/lib/integracao-whatsapp/client";
import { obterMetaWhatsappPublicConfig } from "@/shared/constants/meta-whatsapp";

export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "ler");
  if (denied) return denied;

  const meta = obterMetaWhatsappPublicConfig();
  const integracaoBackendConfigurada = integracaoWhatsappConfigurada();

  let conexao = null;
  if (integracaoBackendConfigurada) {
    try {
      conexao = await consultarConexaoIntegracaoWhatsapp();
    } catch {
      conexao = null;
    }
  }

  return Response.json({
    integracaoBackendConfigurada,
    meta,
    conexao,
  });
}