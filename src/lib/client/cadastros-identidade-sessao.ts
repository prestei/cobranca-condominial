import type { Cadastros, Cargo, Usuario } from "@/data/catalogo";
import type { PermissoesCargo } from "@/lib/permissions/modulos";
import { serializarPermissoes } from "@/lib/permissions/parse";

export type SessaoParaCadastros = {
  userId: number;
  nome: string;
  cargoId: number;
  email?: string;
};

/** Garante usuário/cargo do logado para `escopoCondominios` / permissões no cliente (sem carregar `/api/usuarios`). */
export function mesclarIdentidadeSessaoNoCadastros(
  cadastros: Cadastros,
  sessao: SessaoParaCadastros | null | undefined,
  permissoes: PermissoesCargo | null | undefined,
): Cadastros {
  if (!sessao?.userId) return cadastros;

  let usuarios = cadastros.usuarios;
  if (!usuarios.some((item) => item.id === sessao.userId)) {
    const usuarioSessao: Usuario = {
      id: sessao.userId,
      codigo: "",
      cargoId: sessao.cargoId,
      nome: sessao.nome,
      telefone: "",
      email: sessao.email ?? "",
      senha: "",
      ativo: true,
    };
    usuarios = [...usuarios, usuarioSessao];
  }

  let cargos = cadastros.cargos;
  if (permissoes && !cargos.some((item) => item.id === sessao.cargoId)) {
    const cargoSessao: Cargo = {
      id: sessao.cargoId,
      nome: "",
      descricao: "",
      permissaoJson: serializarPermissoes(permissoes),
      ativo: true,
    };
    cargos = [...cargos, cargoSessao];
  }

  if (usuarios === cadastros.usuarios && cargos === cadastros.cargos) {
    return cadastros;
  }
  return { ...cadastros, usuarios, cargos };
}