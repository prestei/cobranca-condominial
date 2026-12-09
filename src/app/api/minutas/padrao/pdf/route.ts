import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { bufferPdfTemplate } from "@/lib/minutas/pdf-template-buffer";
import { MinutaServiceError, obterPdfMinutaPadrao } from "@/lib/minutas/service";

export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "ler");
  if (denied) return denied;

  try {
    const buffer = await obterPdfMinutaPadrao(session.userId);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="minuta-padrao.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    const fallback = bufferPdfTemplate({ templatePdf: null, isDefault: true });
    if (fallback) {
      return new Response(new Uint8Array(fallback), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'inline; filename="minuta-padrao.pdf"',
          "Cache-Control": "no-store",
        },
      });
    }
    return Response.json({ error: "Não foi possível abrir o PDF." }, { status: 500 });
  }
}