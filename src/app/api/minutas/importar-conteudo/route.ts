import { isErrorResponse, requireSession } from "@/lib/api/require-auth";
import { temPermissao } from "@/lib/permissions/check";
import { permissionsForUserId } from "@/lib/db/repositories/identity-repository";
import { importarArquivoParaHtmlMinuta } from "@/lib/minutas/importar-conteudo";
import { MinutaServiceError } from "@/lib/minutas/service";

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  const perm = await permissionsForUserId(session.userId);
  const pode =
    temPermissao(perm, "minutas", "criar") || temPermissao(perm, "minutas", "editar");
  if (!pode) {
    return Response.json({ error: "Sem permissão para importar minuta." }, { status: 403 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: "Envio inválido." }, { status: 400 });
  }

  const arquivo = formData.get("arquivo");
  if (!(arquivo instanceof File)) {
    return Response.json({ error: "Selecione um arquivo." }, { status: 400 });
  }

  try {
    const buffer = Buffer.from(await arquivo.arrayBuffer());
    const { conteudoHtml, avisos } = await importarArquivoParaHtmlMinuta(arquivo.name, buffer);
    if (!conteudoHtml.trim()) {
      throw new MinutaServiceError(avisos[0] ?? "Não foi possível importar o arquivo.", 400);
    }
    return Response.json({ conteudoHtml, avisos });
  } catch (error) {
    if (error instanceof MinutaServiceError) {
      return Response.json({ error: error.message, avisos: [] }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível importar o arquivo." }, { status: 500 });
  }
}