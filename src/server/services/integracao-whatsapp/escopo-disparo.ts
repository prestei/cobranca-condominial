import { temPermissao } from "@/lib/permissions/check";
import type { PermissoesCargo } from "@/lib/permissions/modulos";

/**
 * Atendente de cobrança: disparo restrito à carteira RE vigente.
 * Mesma regra de `escopoUnidades` (atendimentos.ler sem juridico.ler e sem gestão).
 */
export function usuarioRestritoCarteiraDisparoWhatsapp(permissoes: PermissoesCargo): boolean {
  if (temPermissao(permissoes, "usuarios", "criar")) return false;
  return temPermissao(permissoes, "atendimentos", "ler") && !temPermissao(permissoes, "juridico", "ler");
}
