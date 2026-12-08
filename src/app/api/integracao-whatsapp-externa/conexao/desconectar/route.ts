import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import {
  desconectarConexaoWhatsappExterna,
  IntegracaoWhatsappExternaError,
} from "@/lib/integracao-whatsapp-externa/servico-conexao";

export async function POST() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "editar");
  if (denied) return denied;

  try {
    const result = await desconectarConexaoWhatsappExterna();
    return Response.json(result);
  } catch (error) {
    const status = error instanceof IntegracaoWhatsappExternaError ? error.status : 502;
    return Response.json(
      { error: error instanceof Error ? error.message : "Não foi possível desconectar." },
      { status },
    );
  }
}