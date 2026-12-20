import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { obterDownloadLancamentosMensais } from "@/lib/relatorios/lancamentos-mensais/service";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "dashboard", "ler");
  if (denied) return denied;

  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isFinite(id) || id <= 0) {
    return Response.json({ error: "Identificador inválido." }, { status: 400 });
  }

  const arquivo = await obterDownloadLancamentosMensais(id);
  if (!arquivo) {
    return Response.json({ error: "Planilha não encontrada." }, { status: 404 });
  }

  return new Response(arquivo.buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${arquivo.nomeArquivo}"`,
    },
  });
}