import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { obterPainelConexaoWhatsappExterna } from "@/lib/integracao-whatsapp-externa/servico-conexao";

export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "ler");
  if (denied) return denied;

  const painel = await obterPainelConexaoWhatsappExterna();
  return Response.json(painel);
}