import { parsePropostaNegociacaoId } from "@/lib/api/parse-proposta-id";
import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import {
  baixarArquivoMinutaJaGerada,
  gerarArquivoMinutaProposta,
  MinutaServiceError,
  requestMeta,
  type MinutaDownloadFormato,
} from "@/lib/minutas/service";
import { registrarErroSistema } from "@/server/lib/log-sistema";
import { respostaErroInternoApi } from "@/server/lib/resposta-erro-api";

type RouteContext = { params: Promise<{ id: string }> };

/** Gera o termo no servidor e devolve DOCX/PDF como attachment (somente download no navegador). */
export const maxDuration = 300;

export async function GET(request: Request, context: RouteContext) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const { id: rawId } = await context.params;
  const id = parsePropostaNegociacaoId(rawId ?? "");
  if (id === null) {
    return Response.json({ error: "Identificador inválido." }, { status: 400 });
  }
  const { searchParams } = new URL(request.url);
  const primeiroVencimento = searchParams.get("primeiroVencimento") ?? undefined;
  const vencimentoBoletoHonorarios = searchParams.get("vencimentoBoletoHonorarios") ?? undefined;
  const formatoParam = searchParams.get("formato")?.trim().toLowerCase();
  const formato: MinutaDownloadFormato = formatoParam === "pdf" ? "pdf" : "docx";
  const regenerar = ["1", "true", "sim"].includes(searchParams.get("regenerar")?.trim().toLowerCase() ?? "");
  const somenteArquivo = ["1", "true", "sim"].includes(
    searchParams.get("somenteArquivo")?.trim().toLowerCase() ?? "",
  );
  const documentId = searchParams.get("documentId")?.trim() || undefined;

  const meta = requestMeta(request);

  try {
    if (somenteArquivo) {
      const arquivo = await baixarArquivoMinutaJaGerada(session.userId, id, { formato, documentId }, meta);
      return new Response(arquivo.bytes, {
        status: 200,
        headers: {
          "Content-Type": arquivo.contentType,
          "Content-Disposition": `attachment; filename="${arquivo.nomeArquivo.replace(/"/g, "")}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const arquivo = await gerarArquivoMinutaProposta(
      session.userId,
      id,
      {
        primeiroVencimento,
        vencimentoBoletoHonorarios,
        formato,
        regenerar,
      },
      meta,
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
      registrarErroSistema("api/minuta/download", error, `resposta usuario status=${error.status}`);
      return Response.json({ error: error.message }, { status: error.status });
    }
    return respostaErroInternoApi("api/minuta/download", error, {
      mensagemPadrao: "Não foi possível gerar o termo.",
    });
  }
}