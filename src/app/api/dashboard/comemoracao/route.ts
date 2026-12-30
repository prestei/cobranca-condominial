import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { obterFraseComemoracaoHome } from "@/server/services/dashboard/comemoracao-home-frase-ia";
import { resolverComemoracaoHome } from "@/shared/lib/comemoracao-home";
import { hojeIsoOperacional } from "@/lib/datetime/fuso-operacional";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "dashboard", "ler");
  if (denied) return denied;

  const comemoracao = resolverComemoracaoHome();
  if (!comemoracao) {
    return Response.json({ comemoracao: null });
  }

  const isoDia = hojeIsoOperacional();

  try {
    const { frase, geradaPorIa } = await obterFraseComemoracaoHome(comemoracao, isoDia);
    return Response.json({ comemoracao, frase, geradaPorIa });
  } catch (error) {
    registrarErroSistema("api/dashboard/comemoracao", error);
    return Response.json({ error: "Não foi possível obter a mensagem comemorativa." }, { status: 500 });
  }
}