import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { escopoCondominios } from "@/data/catalogo";
import { loadCadastrosForScope } from "@/lib/db/cadastros-scope";
import { sugerirEnderecoCondominiosEmLote } from "@/lib/importacoes/inadimplencia/sugerir-endereco-condominio-ia";
import type { SugestaoEnderecoCondominioPorId } from "@/shared/types/import-condominio-complemento-cadastro";
import { registrarErroSistema } from "@/server/lib/log-sistema";

function parseBody(body: unknown): { condominioIds: number[] } | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  const raw = record.condominioIds;
  if (!Array.isArray(raw)) return null;
  const condominioIds = raw.filter((item): item is number => typeof item === "number" && item > 0);
  if (condominioIds.length === 0) return null;
  return { condominioIds: [...new Set(condominioIds)] };
}

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const deniedCondominios = await requirePermissao(session, "condominios", "editar");
  const deniedImportacao = await requirePermissao(session, "importacoes", "editar");
  if (deniedCondominios && deniedImportacao) return deniedImportacao;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const input = parseBody(body);
  if (!input) {
    return Response.json({ error: "Informe ao menos um condomínio." }, { status: 400 });
  }

  try {
    const cadastros = await loadCadastrosForScope();
    const escopo = new Set(escopoCondominios(cadastros, session.userId).map((item) => item.id));
    const porId = new Map(cadastros.condominios.map((item) => [item.id, item]));
    const entradas = input.condominioIds
      .filter((id) => escopo.has(id))
      .map((id) => {
        const item = porId.get(id);
        if (!item) return null;
        return { id, nome: item.nome, administradora: item.administradora };
      })
      .filter((item): item is { id: number; nome: string; administradora: string } => item != null);

    const mapa = await sugerirEnderecoCondominiosEmLote(entradas);
    const sugestoes: SugestaoEnderecoCondominioPorId = {};
    for (const [id, sugestao] of mapa) {
      sugestoes[id] = sugestao;
    }
    return Response.json({ sugestoes });
  } catch (error) {
    registrarErroSistema("api/condominios/sugerir-endereco", error);
    return Response.json({ sugestoes: {} });
  }
}