import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { gerarBufferPlanilhaLancamentosMensais } from "@/lib/relatorios/lancamentos-mensais/service";

export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "dashboard", "ler");
  if (denied) return denied;

  const { buffer, nomeArquivo } = await gerarBufferPlanilhaLancamentosMensais();
  return new Response(buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nomeArquivo}"`,
    },
  });
}