import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { requirePermissaoAcaoImportacao } from "@/lib/importacoes/permissoes";

type RouteContext = { params: Promise<{ processoId: string }> };

/** Legado: o histórico só é gravado na confirmação; esta rota não altera mais o banco. */
export async function POST(_request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissaoAcaoImportacao(session, "aprovarImportacao");
  if (denied) return denied;

  const { processoId } = await context.params;
  if (!processoId?.trim()) {
    return Response.json({ error: "Processo inválido." }, { status: 400 });
  }

  return Response.json({ ok: true });
}