import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { importarMinutaPdf, MinutaServiceError } from "@/lib/minutas/service";
import { TIPOS_MINUTA_UI } from "@/shared/constants/minuta-marcadores";
import { requestMeta } from "@/lib/cargos/service";

function tituloDeArquivo(nome: string): string {
  const base = nome.trim().split(/[/\\]/).pop() ?? "Termo de acordo";
  return base.replace(/\.pdf$/i, "").trim() || "Termo de acordo";
}

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: "Envio inválido." }, { status: 400 });
  }

  const arquivo = formData.get("arquivo");
  if (!(arquivo instanceof File)) {
    return Response.json({ error: "Selecione um arquivo PDF." }, { status: 400 });
  }
  if (!/\.pdf$/i.test(arquivo.name)) {
    return Response.json({ error: "Use um arquivo .pdf." }, { status: 400 });
  }

  const tituloCampo = formData.get("titulo");
  const titulo = typeof tituloCampo === "string" && tituloCampo.trim() ? tituloCampo.trim() : tituloDeArquivo(arquivo.name);
  const padrao = formData.get("padrao") === "true" || formData.get("padrao") === "1";
  const atualizarPadrao = formData.get("atualizarPadrao") !== "0";
  const tipoPadrao = TIPOS_MINUTA_UI[0]?.id ?? "termo_acordo_extrajudicial";
  let condominioIds: number[] = [];
  const condosRaw = formData.get("condominioIds");
  if (typeof condosRaw === "string" && condosRaw.trim()) {
    try {
      const parsed = JSON.parse(condosRaw) as unknown;
      if (Array.isArray(parsed)) {
        condominioIds = parsed.map((item) => Number(item)).filter((id) => Number.isInteger(id) && id > 0);
      }
    } catch {
      /* ignora */
    }
  }

  try {
    const pdf = Buffer.from(await arquivo.arrayBuffer());
    const minuta = await importarMinutaPdf(
      session.userId,
      {
        titulo,
        tipo: tipoPadrao,
        conteudoHtml: "<!-- pdf -->",
        padrao,
        condominioIds,
      },
      pdf,
      requestMeta(request),
      { atualizarPadrao },
    );
    return Response.json({ minuta }, { status: 201 });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("[POST /api/minutas/importar]", error);
    return Response.json({ error: "Não foi possível importar o PDF." }, { status: 500 });
  }
}