import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import {
  atualizarVinculo,
  removerVinculo,
  requestMeta,
  UnidadeServiceError,
  type VinculoAtualizacaoInput,
} from "@/lib/unidades/service";

function parseId(raw: string) {
  const id = Number(raw);
  if (!Number.isFinite(id) || id <= 0) return null;
  return id;
}

type RouteContext = { params: Promise<{ id: string; vinculoId: string }> };

function parseVinculoAtualizacaoBody(body: unknown): VinculoAtualizacaoInput | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  const tipoVinculo = typeof record.tipoVinculo === "string" ? record.tipoVinculo : "";
  const principal = record.principal === true ? true : record.principal === false ? false : undefined;
  const observacoes = typeof record.observacoes === "string" ? record.observacoes : undefined;

  let responsavel: VinculoAtualizacaoInput["responsavel"];
  if (record.responsavel && typeof record.responsavel === "object") {
    const r = record.responsavel as Record<string, unknown>;
    responsavel = {
      nome: typeof r.nome === "string" ? r.nome : "",
      cpfCnpj: typeof r.cpfCnpj === "string" ? r.cpfCnpj : "",
      tipoPessoa: typeof r.tipoPessoa === "string" ? r.tipoPessoa : "Fisica",
      telefone: typeof r.telefone === "string" ? r.telefone : "",
      whatsapp: typeof r.whatsapp === "string" ? r.whatsapp : "",
      email: typeof r.email === "string" ? r.email : "",
      endereco: typeof r.endereco === "string" ? r.endereco : "",
      observacoes: typeof r.observacoes === "string" ? r.observacoes : "",
    };
  }

  if (!tipoVinculo) return null;
  return { tipoVinculo, principal, observacoes, responsavel };
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "unidades", "editar");
  if (denied) return denied;

  const { id: rawUnidade, vinculoId: rawVinculo } = await context.params;
  const unidadeId = parseId(rawUnidade);
  const vinculoId = parseId(rawVinculo);
  if (unidadeId === null || vinculoId === null) {
    return Response.json({ error: "Identificador inválido." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const input = parseVinculoAtualizacaoBody(body);
  if (!input) {
    return Response.json({ error: "Dados do vínculo inválidos." }, { status: 400 });
  }

  try {
    const vinculo = await atualizarVinculo(session.userId, unidadeId, vinculoId, input, requestMeta(request));
    return Response.json({ vinculo });
  } catch (error) {
    if (error instanceof UnidadeServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível atualizar o vínculo." }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "unidades", "editar");
  if (denied) return denied;

  const { id: rawUnidade, vinculoId: rawVinculo } = await context.params;
  const unidadeId = parseId(rawUnidade);
  const vinculoId = parseId(rawVinculo);
  if (unidadeId === null || vinculoId === null) {
    return Response.json({ error: "Identificador inválido." }, { status: 400 });
  }

  try {
    removerVinculo(session.userId, unidadeId, vinculoId, requestMeta(request));
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof UnidadeServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível remover o vínculo." }, { status: 500 });
  }
}
