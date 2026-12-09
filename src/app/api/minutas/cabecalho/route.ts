import { readFileSync } from "node:fs";
import path from "node:path";
import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";

const CABECALHO_PATH = path.join(process.cwd(), "data/minutas/cabecalho-termo-acordo-referencia.png");

export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;
  const denied = await requirePermissao(session, "minutas", "ler");
  if (denied) return denied;

  try {
    const buffer = readFileSync(CABECALHO_PATH);
    return new Response(buffer, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return Response.json({ error: "Cabeçalho indisponível." }, { status: 404 });
  }
}