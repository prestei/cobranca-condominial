import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { requestMeta } from "@/lib/cargos/service";
import {
  criarMinuta,
  listarMinutasDoGoogleDrive,
  MinutaServiceError,
  parseMinutaInputFromRecord,
} from "@/lib/minutas/service";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export async function GET(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "ler");
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const busca = searchParams.get("busca")?.trim() ?? "";
  const limiteParam = searchParams.get("limite");
  const limite = limiteParam ? Number(limiteParam) : undefined;

  try {
    const { minutas, avisoListagemDrive } = await listarMinutasDoGoogleDrive(session.userId, {
      busca: busca || undefined,
      limite: limite != null && !Number.isNaN(limite) ? limite : undefined,
    });
    return Response.json({ minutas, avisoListagemDrive });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    registrarErroSistema("api/minutas", error);
    return Response.json({ error: "Não foi possível listar as minutas." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "criar");
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }
  const parsed =
    body && typeof body === "object" ? parseMinutaInputFromRecord(body as Record<string, unknown>) : null;
  if (!parsed) {
    return Response.json({ error: "Dados da minuta inválidos." }, { status: 400 });
  }

  try {
    const minuta = await criarMinuta(session.userId, parsed, requestMeta(request));
    return Response.json({ minuta });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    registrarErroSistema("api/minutas", error);
    return Response.json({ error: "Não foi possível cadastrar a minuta." }, { status: 500 });
  }
}