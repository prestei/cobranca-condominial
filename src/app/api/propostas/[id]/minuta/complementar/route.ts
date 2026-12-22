import { parsePropostaNegociacaoId } from "@/lib/api/parse-proposta-id";
import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { CondominioServiceError } from "@/lib/condominios/service";
import { complementarMinutaProposta, MinutaServiceError } from "@/lib/minutas/service";
import type { MinutaComplementoInput } from "@/lib/minutas/complementar-cadastro-minuta";
import { PropostaNegociacaoServiceError, requestMeta } from "@/lib/negociacoes/service";
import { registrarErroSistema } from "@/server/lib/log-sistema";
import { UnidadeServiceError } from "@/lib/unidades/service";

type RouteContext = { params: Promise<{ id: string }> };

function parseComplementoBody(body: unknown): MinutaComplementoInput | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  const str = (key: string) => (typeof record[key] === "string" ? (record[key] as string) : undefined);

  let condominio: MinutaComplementoInput["condominio"];
  if (record.condominio && typeof record.condominio === "object") {
    const c = record.condominio as Record<string, unknown>;
    const cs = (key: string) => (typeof c[key] === "string" ? (c[key] as string) : undefined);
    condominio = {
      cnpjCredor: cs("cnpjCredor") ?? cs("identificadorExterno"),
      logradouro: cs("logradouro"),
      numero: cs("numero"),
      complemento: cs("complemento"),
      cidade: cs("cidade"),
      estado: cs("estado"),
      cep: cs("cep"),
    };
  }

  let responsavel: MinutaComplementoInput["responsavel"];
  if (record.responsavel && typeof record.responsavel === "object") {
    const r = record.responsavel as Record<string, unknown>;
    const rs = (key: string) => (typeof r[key] === "string" ? (r[key] as string) : undefined);
    const responsavelIdRaw = r.responsavelId;
    responsavel = {
      responsavelId:
        responsavelIdRaw !== undefined && responsavelIdRaw !== null ? Number(responsavelIdRaw) : undefined,
      nome: rs("nome"),
      cpfCnpj: rs("cpfCnpj"),
      endereco: rs("endereco"),
      telefone: rs("telefone"),
      whatsapp: rs("whatsapp"),
    };
  }

  return {
    condominio,
    responsavel,
    primeiroVencimento: str("primeiroVencimento"),
    vencimentoBoletoHonorarios: str("vencimentoBoletoHonorarios"),
  };
}

export async function POST(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const { id: rawId } = await context.params;
  const id = parsePropostaNegociacaoId(rawId ?? "");
  if (id === null) {
    return Response.json({ error: "Identificador inválido." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const input = parseComplementoBody(body);
  if (!input) {
    return Response.json({ error: "Dados inválidos." }, { status: 400 });
  }

  try {
    const resultado = await complementarMinutaProposta(session.userId, id, input, requestMeta(request));
    return Response.json(resultado);
  } catch (error) {
    if (
      error instanceof MinutaServiceError ||
      error instanceof CondominioServiceError ||
      error instanceof UnidadeServiceError ||
      error instanceof PropostaNegociacaoServiceError
    ) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    registrarErroSistema("api/minuta/complementar", error);
    return Response.json({ error: "Não foi possível salvar os dados do termo." }, { status: 500 });
  }
}