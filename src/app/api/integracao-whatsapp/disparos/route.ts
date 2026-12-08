import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { obterPainelDisparoWhatsapp } from "@/lib/integracao-whatsapp/servico-disparo";

export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "ler");
  if (denied) return denied;

  const painel = await obterPainelDisparoWhatsapp();
  return Response.json(painel);
}