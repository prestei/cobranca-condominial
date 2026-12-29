import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { requirePermissaoAcaoImportacao } from "@/lib/importacoes/permissoes";
import {
  ImportacaoDebitosError,
  atribuirCondominioPreviewImportacaoDebitos,
} from "@/lib/importacoes/debitos-service";

function parseBody(body: unknown): {
  sessaoPreviaId: string;
  hashArquivo: string;
  condominioId: number;
} | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  const sessaoPreviaId = typeof record.sessaoPreviaId === "string" ? record.sessaoPreviaId.trim() : "";
  const hashArquivo = typeof record.hashArquivo === "string" ? record.hashArquivo.trim() : "";
  const condominioId =
    typeof record.condominioId === "number" ? record.condominioId : Number(record.condominioId);
  if (!sessaoPreviaId || !hashArquivo || !Number.isFinite(condominioId) || condominioId <= 0) return null;
  return { sessaoPreviaId, hashArquivo, condominioId };
}

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissaoAcaoImportacao(session, "corrigirRegistros");
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const input = parseBody(body);
  if (!input) {
    return Response.json({ error: "Informe sessão, hash do arquivo e condomínio." }, { status: 400 });
  }

  try {
    const resultado = await atribuirCondominioPreviewImportacaoDebitos(session.userId, input);
    return Response.json(resultado);
  } catch (error) {
    if (error instanceof ImportacaoDebitosError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível atribuir o condomínio." }, { status: 500 });
  }
}