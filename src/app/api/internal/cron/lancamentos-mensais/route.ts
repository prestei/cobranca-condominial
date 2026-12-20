import { executarCicloLancamentosMensais } from "@/lib/relatorios/lancamentos-mensais/job-periodico";
import { publicarPlanilhaLancamentosMensais } from "@/lib/relatorios/lancamentos-mensais/service";

function autorizado(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const header = request.headers.get("authorization")?.trim() ?? "";
  if (header === `Bearer ${secret}`) return true;
  const query = new URL(request.url).searchParams.get("secret")?.trim();
  return query === secret;
}

export async function POST(request: Request) {
  if (!autorizado(request)) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }

  const forcar = new URL(request.url).searchParams.get("forcar") === "1";
  if (forcar) {
    const resultado = await publicarPlanilhaLancamentosMensais({ enviarEmail: true });
    return Response.json({ ok: true, forcar: true, ...resultado });
  }

  const ciclo = await executarCicloLancamentosMensais();
  return Response.json({ ok: true, ...ciclo });
}