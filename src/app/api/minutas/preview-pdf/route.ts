import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { gerarPdfPreviewTermoAcordo } from "@/lib/minutas/preview-pdf-termo";
import { MinutaServiceError } from "@/lib/minutas/service";

function respostaPdfPreview(buffer: Buffer): Response {
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="minuta-preview.pdf"',
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "ler");
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const minutaId = searchParams.get("minutaId") ?? undefined;

  try {
    const buffer = await gerarPdfPreviewTermoAcordo(minutaId);
    return respostaPdfPreview(buffer);
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível gerar a prévia do PDF." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "ler");
  if (denied) return denied;

  let body: { minutaId?: string; conteudoHtml?: string };
  try {
    body = (await request.json()) as { minutaId?: string; conteudoHtml?: string };
  } catch {
    return Response.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  try {
    const buffer = await gerarPdfPreviewTermoAcordo(body.minutaId, body.conteudoHtml);
    return respostaPdfPreview(buffer);
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível gerar a prévia do PDF." }, { status: 500 });
  }
}