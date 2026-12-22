import { Cargo, Usuario } from "@/data/catalogo";
import { prisma } from "@/lib/db/prisma";
import { mapRoleToCargo, mapUserToUsuario } from "@/lib/db/mappers";
import { entradaLoginCoincideCodigo } from "@/lib/auth/codigo";
import { permissoesPadraoPorNome } from "@/lib/permissions/seeds";
import {
  cargoTemAlgumaPermissao,
  garantirPermissaoVisualizarInicio,
  parsePermissoesJson,
  permissoesVazias,
  serializarPermissoes,
  unirPermissoesCargo,
} from "@/lib/permissions/parse";
import type { PermissoesCargo } from "@/lib/permissions/modulos";

export async function listRoles(): Promise<Cargo[]> {
  const rows = await prisma.cargo.findMany({ orderBy: { id: "asc" } });
  return rows.map(mapRoleToCargo);
}

export async function listUsers(): Promise<Usuario[]> {
  const rows = await prisma.usuario.findMany({ orderBy: { id: "asc" } });
  return rows.map(mapUserToUsuario);
}

export async function findUserById(id: number): Promise<Usuario | null> {
  const row = await prisma.usuario.findUnique({ where: { id } });
  return row ? mapUserToUsuario(row) : null;
}

export async function registrarUltimoAcessoUsuario(userId: number): Promise<void> {
  await prisma.usuario.update({
    where: { id: userId },
    data: { ultimo_acesso_em: new Date() },
  });
}

export async function findUserByLoginCode(codigo: string): Promise<Usuario | null> {
  if (!codigo.trim()) return null;
  const rows = await prisma.usuario.findMany({
    where: { ativo: true },
    orderBy: { id: "asc" },
  });
  const found = rows.find((row) => entradaLoginCoincideCodigo(codigo, row.codigo, row.codigo_re));
  return found ? mapUserToUsuario(found) : null;
}

export async function permissionsForUserId(userId: number): Promise<PermissoesCargo> {
  const row = await prisma.usuario.findUnique({
    where: { id: userId },
    include: { cargo: true },
  });
  if (!row?.cargo) return permissoesVazias();
  return parsePermissoesJson(row.cargo.permissao_json ?? "{}");
}

export async function upsertRole(cargo: Cargo): Promise<Cargo> {
  const row = await prisma.cargo.upsert({
    where: { id: cargo.id },
    create: {
      id: cargo.id,
      nome: cargo.nome,
      descricao: cargo.descricao ?? "",
      permissao_json: cargo.permissaoJson ?? "{}",
      ativo: cargo.ativo !== false,
    },
    update: {
      nome: cargo.nome,
      descricao: cargo.descricao ?? "",
      permissao_json: cargo.permissaoJson ?? "{}",
      ativo: cargo.ativo !== false,
    },
  });
  return mapRoleToCargo(row);
}

export async function deleteRole(roleId: number): Promise<void> {
  await prisma.cargo.delete({ where: { id: roleId } });
}

export async function upsertUser(usuario: Usuario): Promise<Usuario> {
  const row = await prisma.usuario.upsert({
    where: { id: usuario.id },
    create: {
      id: usuario.id,
      codigo: usuario.codigo,
      codigo_re: usuario.codigoRe?.trim() || null,
      cargo_id: usuario.cargoId,
      nome: usuario.nome,
      telefone: usuario.telefone?.trim() || null,
      email: usuario.email?.trim() || null,
      senha: usuario.senha || null,
      foto_perfil: usuario.avatar?.trim() || null,
      ativo: usuario.ativo !== false,
    },
    update: {
      codigo: usuario.codigo,
      codigo_re: usuario.codigoRe?.trim() || null,
      cargo_id: usuario.cargoId,
      nome: usuario.nome,
      telefone: usuario.telefone?.trim() || null,
      email: usuario.email?.trim() || null,
      ...(usuario.senha ? { senha: usuario.senha } : {}),
      foto_perfil: usuario.avatar?.trim() || null,
      ativo: usuario.ativo !== false,
    },
  });
  return mapUserToUsuario(row);
}

export async function deleteUser(userId: number): Promise<void> {
  await prisma.usuario.delete({ where: { id: userId } });
}

export async function nextUserId(): Promise<number> {
  const agg = await prisma.usuario.aggregate({ _max: { id: true } });
  return (agg._max.id ?? 0) + 1;
}

export async function nextRoleId(): Promise<number> {
  const agg = await prisma.cargo.aggregate({ _max: { id: true } });
  return (agg._max.id ?? 0) + 1;
}

/** Repara união de permissões dos cargos de fábrica já existentes no banco. Dados iniciais: `prisma db seed`. */
export async function ensureIdentitySeed(): Promise<{ cargos: Cargo[]; usuarios: Usuario[] }> {
  const cargos = await listRoles();
  for (const cargo of cargos) {
    const padrao = permissoesPadraoPorNome(cargo.nome);
    const atual = parsePermissoesJson(cargo.permissaoJson);
    if (!cargoTemAlgumaPermissao(atual)) {
      if (padrao) {
        await upsertRole({ ...cargo, permissaoJson: serializarPermissoes(padrao) });
      }
      continue;
    }
    const mesclado = garantirPermissaoVisualizarInicio(
      padrao ? unirPermissoesCargo(atual, padrao) : atual,
    );
    const proximoJson = serializarPermissoes(mesclado);
    if (proximoJson !== (cargo.permissaoJson ?? "{}")) {
      await upsertRole({ ...cargo, permissaoJson: proximoJson });
    }
  }

  const usuarios = await listUsers();
  return { cargos: await listRoles(), usuarios };
}

export async function userIsReferenced(userId: number): Promise<boolean> {
  const [tickets, imports, audits] = await Promise.all([
    prisma.atendimento.count({ where: { usuario_id: userId } }),
    prisma.importacao.count({ where: { usuario_id: userId } }),
    prisma.log_auditoria.count({ where: { usuario_id: userId } }),
  ]);
  return tickets + imports + audits > 0;
}

export async function roleIsAssigned(roleId: number): Promise<boolean> {
  const count = await prisma.usuario.count({ where: { cargo_id: roleId } });
  return count > 0;
}