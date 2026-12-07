import { parsePermissoesJson, permissoesVazias } from "@/lib/permissions/parse";
import type { PermissoesCargo } from "@/lib/permissions/modulos";

/** Snapshot mínimo de cadastros para derivar permissões (seguro no cliente). */
export type CadastrosParaPermissoes = {
  usuarios: Array<{ id: number; cargoId: number }>;
  cargos: Array<{ id: number; permissaoJson: string }>;
};

/** Permissões a partir de um snapshot explícito (sem I/O de banco). */
export function permissoesDoUsuarioComCadastros(
  userId: number,
  cadastros: CadastrosParaPermissoes,
): PermissoesCargo {
  const usuario = cadastros.usuarios.find((item) => item.id === userId);
  if (!usuario) return permissoesVazias();
  const cargo = cadastros.cargos.find((item) => item.id === usuario.cargoId);
  if (!cargo) return permissoesVazias();
  return parsePermissoesJson(cargo.permissaoJson);
}