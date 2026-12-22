import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { obterPainelDisparoWhatsapp } from "@/lib/integracao-whatsapp/servico-disparo";
import { registrarErroSistema } from "@/server/lib/log-sistema";

export async function GET(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "ler");
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const somenteResumo =
    searchParams.get("resumo") === "1" || searchParams.get("resumo") === "true";
  const filtroCondominioNome = searchParams.get("condominio")?.trim() || undefined;

  try {
    const painel = await obterPainelDisparoWhatsapp({
      usuarioId: session.userId,
      ...(somenteResumo || filtroCondominioNome
        ? {
            somenteResumo: somenteResumo && !filtroCondominioNome ? true : somenteResumo,
            filtroCondominioNome,
          }
        : {}),
    });
    return Response.json(painel);
  } catch (error) {
    registrarErroSistema("api/whatsapp-disparos", error);
    return Response.json(
      { error: "Não foi possível carregar o painel de disparos." },
      { status: 500 },
    );
  }
}