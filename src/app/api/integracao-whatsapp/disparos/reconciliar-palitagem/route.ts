import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import { prisma } from "@/lib/db/prisma";
import {
  reconciliarPalitagemDisparoUnidade,
  reconciliarPalitagensDisparoEnviadosRecentes,
} from "@/lib/integracao-whatsapp/servico-disparo";

export async function POST(request: Request) {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "disparos_whatsapp", "editar");
  if (denied) return denied;

  let body: { unidadeIds?: number[]; identificacoes?: string[]; recentes?: boolean };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  if (body.recentes === true) {
    await reconciliarPalitagensDisparoEnviadosRecentes();
    return Response.json({ ok: true, modo: "recentes" });
  }

  const ids = new Set<number>();
  for (const raw of body.unidadeIds ?? []) {
    if (Number.isInteger(raw) && raw > 0) ids.add(raw);
  }
  for (const rotulo of body.identificacoes ?? []) {
    const texto = String(rotulo).trim();
    if (!texto) continue;
    const row = await prisma.unidade.findFirst({
      where: { identificacao: texto },
      select: { id: true },
    });
    if (row) ids.add(row.id);
  }

  if (ids.size === 0) {
    return Response.json(
      { error: "Informe unidadeIds, identificacoes ou recentes: true." },
      { status: 400 },
    );
  }

  const resultados: { unidadeId: number; registrou: boolean }[] = [];
  for (const unidadeId of ids) {
    const registrou = await reconciliarPalitagemDisparoUnidade(unidadeId);
    resultados.push({ unidadeId, registrou });
  }
  return Response.json({ ok: true, resultados });
}