import { parsePropostaNegociacaoId } from "@/lib/api/parse-proposta-id";
import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { MinutaServiceError } from "@/lib/minutas/service";
import {
  enviarMinutaParaAssinaturaClicksign,
  IntegracaoClicksignError,
  obterAssinaturaClicksignMinutaProposta,
} from "@/lib/integracao-clicksign/servico";
import { registrarErroSistema } from "@/server/lib/log-sistema";
import { respostaErroInternoApi } from "@/server/lib/resposta-erro-api";

type RouteContext = { params: Promise<{ id: string }> };

export const maxDuration = 300;

export async function GET(_request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const { id: rawId } = await context.params;
  const id = parsePropostaNegociacaoId(rawId ?? "");
  if (id === null) {
    return Response.json({ error: "Identificador inválido." }, { status: 400 });
  }

  try {
    const resultado = await obterAssinaturaClicksignMinutaProposta(session.userId, id);
    return Response.json(resultado);
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return respostaErroInternoApi("api/minuta/assinatura-clicksign GET", error, {
      mensagemPadrao: "Não foi possível consultar a assinatura.",
    });
  }
}

export async function POST(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const { id: rawId } = await context.params;
  const id = parsePropostaNegociacaoId(rawId ?? "");
  if (id === null) {
    return Response.json({ error: "Identificador inválido." }, { status: 400 });
  }

  let body: Record<string, unknown> = {};
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === "object") body = parsed as Record<string, unknown>;
  } catch {
    /* corpo opcional */
  }

  const regenerar = body.regenerar === true || body.regenerar === "true";
  const primeiroVencimento =
    typeof body.primeiroVencimento === "string" ? body.primeiroVencimento : undefined;
  const vencimentoBoletoHonorarios =
    typeof body.vencimentoBoletoHonorarios === "string" ? body.vencimentoBoletoHonorarios : undefined;

  try {
    const assinatura = await enviarMinutaParaAssinaturaClicksign(session.userId, id, {
      regenerar,
      primeiroVencimento,
      vencimentoBoletoHonorarios,
    });
    return Response.json({ assinatura });
  } catch (error) {
    if (error instanceof IntegracaoClicksignError) {
      registrarErroSistema("api/minuta/assinatura-clicksign", error, `usuario code=${error.code}`);
      return Response.json({ error: error.message, code: error.code }, { status: error.status });
    }
    if (error instanceof MinutaServiceError) {
      registrarErroSistema("api/minuta/assinatura-clicksign", error, `usuario status=${error.status}`);
      return Response.json({ error: error.message }, { status: error.status });
    }
    return respostaErroInternoApi("api/minuta/assinatura-clicksign POST", error, {
      mensagemPadrao: "Não foi possível enviar o termo à Clicksign.",
    });
  }
}