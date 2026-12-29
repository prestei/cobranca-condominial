import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { requestMeta } from "@/lib/atendimentos/service";
import {
  IntegracaoWhatsappServiceError,
  alterarInclusaoMassaItensDisparoWhatsapp,
  atualizarItensDisparoWhatsapp,
} from "@/lib/integracao-whatsapp/servico-disparo";

export async function PATCH(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "editar");
  if (denied) return denied;

  let body: {
    selecaoMassa?: "incluir" | "excluir";
    condominioId?: number;
    itens?: Array<{
      id: number;
      incluido?: boolean;
      telefone?: string;
      email?: string;
      responsavelId?: number;
    }>;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  if (body.selecaoMassa === "incluir" || body.selecaoMassa === "excluir") {
    try {
      const painel = await alterarInclusaoMassaItensDisparoWhatsapp(
        body.selecaoMassa,
        {
          usuarioId: session.userId,
          meta: requestMeta(request),
        },
        {
          condominioId:
            typeof body.condominioId === "number" && Number.isFinite(body.condominioId)
              ? body.condominioId
              : undefined,
        },
      );
      return Response.json(painel);
    } catch (error) {
      if (error instanceof IntegracaoWhatsappServiceError) {
        return Response.json({ error: error.message }, { status: error.status });
      }
      return Response.json({ error: "Não foi possível atualizar a seleção." }, { status: 500 });
    }
  }

  if (!Array.isArray(body.itens) || body.itens.length === 0) {
    return Response.json({ error: "Informe ao menos um item." }, { status: 400 });
  }

  try {
    const painel = await atualizarItensDisparoWhatsapp(body.itens, {
      usuarioId: session.userId,
      meta: requestMeta(request),
    });
    return Response.json(painel);
  } catch (error) {
    if (error instanceof IntegracaoWhatsappServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível atualizar os itens." }, { status: 500 });
  }
}