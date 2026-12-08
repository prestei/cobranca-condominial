import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { atualizarConfigDisparoWhatsapp } from "@/lib/integracao-whatsapp/servico-disparo";

export async function PATCH(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "editar");
  if (denied) return denied;

  let body: {
    ativo?: boolean;
    templateName?: string;
    languageCode?: string;
    variaveisOrdem?: string[];
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  const config = await atualizarConfigDisparoWhatsapp(body);
  return Response.json({ config });
}