import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import {
  gerarArquivoMinutaUnidade,
  MinutaServiceError,
  requestMeta,
  type MinutaDownloadFormato,
} from "@/lib/minutas/service";
import { registrarErroSistema } from "@/server/lib/log-sistema";
import { respostaErroInternoApi } from "@/server/lib/resposta-erro-api";

type RouteContext = { params: Promise<{ id: string }> };

function parseId(raw: string) {
  const id = Number(raw);
  if (!Number.isFinite(id) || id <= 0) return null;
  return id;
}

export const maxDuration = 300;

export async function GET(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const { id: rawId } = await context.params;
  const id = parseId(rawId ?? "");
  if (id === null) {
    return Response.json({ error: "Identificador inválido." }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const primeiroVencimento = searchParams.get("primeiroVencimento") ?? undefined;
  const vencimentoBoletoHonorarios = searchParams.get("vencimentoBoletoHonorarios") ?? undefined;
  const formatoParam = searchParams.get("formato")?.trim().toLowerCase();
  const formato: MinutaDownloadFormato = formatoParam === "pdf" ? "pdf" : "docx";

  try {
    const arquivo = await gerarArquivoMinutaUnidade(
      session.userId,
      id,
      {
        primeiroVencimento,
        vencimentoBoletoHonorarios,
        formato,
        regenerar: true,
      },
      requestMeta(request),
    );
    return new Response(arquivo.bytes, {
      status: 200,
      headers: {
        "Content-Type": arquivo.contentType,
        "Content-Disposition": `attachment; filename="${arquivo.nomeArquivo.replace(/"/g, "")}"`,
        "Cache-Control": "no-store",
        ...(arquivo.avisoScriptDesatualizado
          ? { "X-Minuta-Aviso": encodeURIComponent(arquivo.avisoScriptDesatualizado) }
          : {}),
      },
    });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      registrarErroSistema("api/unidades/minuta/download", error, `resposta usuario status=${error.status}`);
      return Response.json({ error: error.message }, { status: error.status });
    }
    return respostaErroInternoApi("api/unidades/minuta/download", error, {
      mensagemPadrao: "Não foi possível gerar o termo.",
    });
  }
}