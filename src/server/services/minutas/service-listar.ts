import { prisma } from "@/lib/db/prisma";
import { permissionsForUserId } from "@/lib/db/repositories/identity-repository";
import { temPermissao } from "@/lib/permissions/check";
import { parseCondominioIdsJson } from "@/lib/minutas/json-condominios";
import { urlEditarGoogleDocumento } from "@/lib/minutas/google-document";
import type { MinutaTemplate } from "@/lib/minutas/tipos";

export class MinutaServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

type MinutaListRow = {
  id: string;
  titulo: string;
  tipo: string;
  id_documento_google: string | null;
  padrao: boolean;
  condominios_json: string | null;
  criado_em: Date;
  atualizado_em: Date;
  criado_por_id: number | null;
};

function mapRowListagem(row: MinutaListRow): MinutaTemplate {
  const googleDocumentId = row.id_documento_google?.trim() || null;
  return {
    id: row.id,
    titulo: row.titulo,
    tipo: row.tipo,
    googleDocumentId,
    urlGoogleDocs: googleDocumentId ? urlEditarGoogleDocumento(googleDocumentId) : null,
    padrao: row.padrao,
    condominioIds: parseCondominioIdsJson(row.condominios_json),
    criadoEm: row.criado_em.toISOString(),
    atualizadoEm: row.atualizado_em.toISOString(),
    criadoPorId: row.criado_por_id,
  };
}

async function assertPermissao(userId: number, acao: "ler" | "criar" | "editar" | "excluir") {
  const perm = await permissionsForUserId(userId);
  if (!temPermissao(perm, "minutas", acao)) {
    throw new MinutaServiceError(`Sem permissão para ${acao} minutas.`, 403);
  }
}

export async function listarMinutas(userId: number): Promise<MinutaTemplate[]> {
  await assertPermissao(userId, "ler");
  const rows = await prisma.acordo_modelo_minuta.findMany({
    orderBy: { titulo: "asc" },
    select: {
      id: true,
      titulo: true,
      tipo: true,
      id_documento_google: true,
      padrao: true,
      condominios_json: true,
      criado_em: true,
      atualizado_em: true,
      criado_por_id: true,
    },
  });
  return rows.map((row) => mapRowListagem(row));
}