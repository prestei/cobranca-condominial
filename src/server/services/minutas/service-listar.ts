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
  title: string;
  type: string;
  googleDocumentId: string | null;
  isDefault: boolean;
  condominiumsJson: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdById: number | null;
};

function mapRowListagem(row: MinutaListRow): MinutaTemplate {
  const googleDocumentId = row.googleDocumentId?.trim() || null;
  return {
    id: row.id,
    titulo: row.title,
    tipo: row.type,
    googleDocumentId,
    urlGoogleDocs: googleDocumentId ? urlEditarGoogleDocumento(googleDocumentId) : null,
    padrao: row.isDefault,
    condominioIds: parseCondominioIdsJson(row.condominiumsJson),
    criadoEm: row.createdAt.toISOString(),
    atualizadoEm: row.updatedAt.toISOString(),
    criadoPorId: row.createdById,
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
  const rows = await prisma.agreementMinutaTemplate.findMany({
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      type: true,
      googleDocumentId: true,
      isDefault: true,
      condominiumsJson: true,
      createdAt: true,
      updatedAt: true,
      createdById: true,
    },
  });
  return rows.map((row) => mapRowListagem(row));
}