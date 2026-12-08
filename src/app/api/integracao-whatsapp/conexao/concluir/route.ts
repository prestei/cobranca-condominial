import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import {
  concluirCadastroWhatsappIntegracao,
  integracaoWhatsappConfigurada,
} from "@/lib/integracao-whatsapp/client";

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "editar");
  if (denied) return denied;

  if (!integracaoWhatsappConfigurada()) {
    return Response.json({ error: "Integração com o assistente não configurada." }, { status: 503 });
  }

  let body: { code?: string; waba_id?: string; phone_number_id?: string; coexistence?: boolean };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  if (!body.code?.trim()) {
    return Response.json({ error: "Código de autorização ausente." }, { status: 400 });
  }

  try {
    const result = await concluirCadastroWhatsappIntegracao({
      code: body.code.trim(),
      waba_id: body.waba_id,
      phone_number_id: body.phone_number_id,
      coexistence: body.coexistence === true,
    });
    return Response.json(result);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Não foi possível concluir o cadastro." },
      { status: 502 },
    );
  }
}