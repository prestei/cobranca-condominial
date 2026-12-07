import { Cadastros } from "@/data/catalogo";
import { permissionsForUserId } from "@/lib/db/repositories/identity-repository";
import { tryGetRequestCatalog } from "@/lib/db/request-catalog";
import type { PermissoesCargo } from "@/lib/permissions/modulos";
import { permissoesDoUsuarioComCadastros } from "@/shared/lib/permissoes-com-cadastros";

export { permissoesDoUsuarioComCadastros } from "@/shared/lib/permissoes-com-cadastros";

/** Fonte única de permissões em runtime (PostgreSQL via Prisma). */
export async function resolverPermissoesUsuario(userId: number): Promise<PermissoesCargo> {
  return permissionsForUserId(userId);
}

/**
 * Leitura síncrona do catálogo em memória (legado — UI e módulos ainda não migrados).
 * Para checagens de identidade/cargos no servidor, prefira `resolverPermissoesUsuario`.
 */
export function permissoesDoUsuarioId(userId: number, cadastros?: Cadastros): PermissoesCargo {
  const base = cadastros ?? tryGetRequestCatalog();
  if (!base) {
    throw new Error("permissoesDoUsuarioId exige cadastros explícitos fora do escopo de importação.");
  }
  return permissoesDoUsuarioComCadastros(userId, base);
}