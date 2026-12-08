import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { iniciarCadastroWhatsappIntegracao, integracaoWhatsappConfigurada } from "@/lib/integracao-whatsapp/client";

export async function POST() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "editar");
  if (denied) return denied;

  if (!integracaoWhatsappConfigurada()) {
    return Response.json({ error: "Integração com o assistente não configurada." }, { status: 503 });
  }

  try {
    const result = await iniciarCadastroWhatsappIntegracao();
    return Response.json(result);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Não foi possível iniciar o cadastro." },
      { status: 502 },
    );
  }
}