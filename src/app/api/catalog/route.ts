import { isErrorResponse, requireSession } from "@/lib/api/require-auth";

/** Removido: a UI carrega cada domínio pela API própria (`/api/debitos`, `/api/condominios`, etc.). */
export async function GET() {
  const session = await requireSession();
  if (isErrorResponse(session)) return session;

  return Response.json(
    {
      error:
        "O endpoint de catálogo único foi descontinuado. Use as rotas por domínio (ex.: /api/condominios, /api/unidades, /api/debitos).",
    },
    { status: 410 },
  );
}