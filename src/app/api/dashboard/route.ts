import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { DashboardServiceError, obterDashboard } from "@/lib/dashboard/service";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export async function GET(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "dashboard", "ler");
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const dataBase = searchParams.get("dataBase")?.trim();
  const operacaoDe = searchParams.get("operacaoDe")?.trim();
  const operacaoAte = searchParams.get("operacaoAte")?.trim();
  const limiteRaw = Number(searchParams.get("limiteDias"));
  const limiteDias = Number.isFinite(limiteRaw) && limiteRaw >= 1 ? limiteRaw : undefined;

  try {
    const dashboard = await obterDashboard(session.userId, { dataBase, limiteDias, operacaoDe, operacaoAte });
    return Response.json({ dashboard });
  } catch (error) {
    if (error instanceof DashboardServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    registrarErroSistema("api/dashboard", error);
    return Response.json({ error: "Não foi possível carregar o dashboard." }, { status: 500 });
  }
}
