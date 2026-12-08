import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import {
  concluirConexaoWhatsappExterna,
  IntegracaoWhatsappExternaError,
} from "@/lib/integracao-whatsapp-externa/servico-conexao";

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "editar");
  if (denied) return denied;

  let body: { code?: string; waba_id?: string; phone_number_id?: string; coexistence?: boolean };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  try {
    const result = await concluirConexaoWhatsappExterna({
      code: body.code ?? "",
      waba_id: body.waba_id,
      phone_number_id: body.phone_number_id,
      coexistence: body.coexistence,
    });
    return Response.json(result);
  } catch (error) {
    const status = error instanceof IntegracaoWhatsappExternaError ? error.status : 502;
    return Response.json(
      { error: error instanceof Error ? error.message : "Não foi possível concluir o cadastro." },
      { status },
    );
  }
}