/**
 * Cargos de fábrica + único colaborador PRESTEI (administrador).
 * Permissões alinhadas a src/server/services/permissions/seeds.ts
 */
import { PrismaClient } from "@prisma/client";

const SENHA_PRESTEI_HASH = "$2b$12$/UhciRXh66gjGveqckiPl.aqXSXcC/2hwJNaAGwvHDEgX0SPt7Vvq";

const ROLES = [
  {
    id: 1,
    name: "Administrador",
    description: "Cadastros, relatórios, exportações e correção de registros.",
    permissionJson:
      '{"dashboard":{"ler":true},"atendimentos":{"ler":true,"criar":true,"editar":true,"excluir":true},"debitos":{"ler":true,"criar":true,"editar":true,"excluir":true},"juridico":{"ler":true,"criar":true,"editar":true},"negociacoes":{"ler":true,"criar":true,"editar":true,"confirmar":true,"recusar":true,"cancelar":true},"condominios":{"ler":true,"criar":true,"editar":true,"excluir":true},"unidades":{"ler":true,"criar":true,"editar":true,"excluir":true},"relatorios":{"ler":true,"exportar":true},"importacoes":{"ler":true,"criar":true,"editar":true,"excluir":true},"usuarios":{"ler":true,"criar":true,"editar":true,"excluir":true},"cargos":{"ler":true,"criar":true,"editar":true,"excluir":true},"auditoria":{"ler":true}}',
    active: true,
  },
  {
    id: 2,
    name: "Atendente",
    description: "Registra atendimentos e acompanha os próprios retornos.",
    permissionJson:
      '{"dashboard":{"ler":true},"atendimentos":{"ler":true,"criar":true,"editar":true},"debitos":{"ler":true},"juridico":{"criar":true},"negociacoes":{"ler":true,"criar":true,"confirmar":true},"importacoes":{"ler":true,"criar":true,"editar":true}}',
    active: true,
  },
  {
    id: 3,
    name: "Advogado",
    description: "Consulta relatórios e o histórico dos condomínios sob sua responsabilidade.",
    permissionJson:
      '{"dashboard":{"ler":true},"atendimentos":{"ler":true,"criar":true,"editar":true},"debitos":{"ler":true},"juridico":{"ler":true,"criar":true,"editar":true},"negociacoes":{"ler":true,"criar":true,"editar":true,"confirmar":true,"recusar":true,"cancelar":true},"condominios":{"ler":true},"unidades":{"ler":true},"relatorios":{"ler":true,"exportar":true}}',
    active: true,
  },
];

const prisma = new PrismaClient();

async function main() {
  for (const role of ROLES) {
    await prisma.role.upsert({
      where: { id: role.id },
      create: role,
      update: {
        name: role.name,
        description: role.description,
        permissionJson: role.permissionJson,
        active: role.active,
      },
    });
  }

  await prisma.user.deleteMany({});
  await prisma.user.create({
    data: {
      id: 1,
      code: "PRESTEI",
      roleId: 1,
      name: "Prestei",
      email: "prestei@danieljorgeadv.com",
      phone: "",
      password: SENHA_PRESTEI_HASH,
      reCode: "RE-10000",
      active: true,
    },
  });

  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('role', 'id'), GREATEST((SELECT MAX(id) FROM role), 1))`,
  );
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('"user"', 'id'), GREATEST((SELECT MAX(id) FROM "user"), 1))`,
  );

  console.log("Identidade OK: 3 cargos + usuário PRESTEI (RE-10000).");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());