import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { listarPainelLancamentosMensais } from "@/lib/relatorios/lancamentos-mensais/service";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "dashboard", "ler");
  if (denied) return denied;

  try {
    const painel = await listarPainelLancamentosMensais();
    return Response.json({ painel });
  } catch (error) {
    registrarErroSistema("api/lancamentos-mensais", error);
    const mensagem =
      error instanceof Error && /does not exist|relation.*não existe/i.test(error.message)
        ? "Histórico de planilhas indisponível: execute as migrations do banco (prisma migrate deploy)."
        : "Não foi possível carregar a planilha de lançamentos.";
    return Response.json({ error: mensagem }, { status: 500 });
  }
}