/**
 * Seed inicial do banco — única fonte de cargos de fábrica e colaboradores iniciais.
 * Executar: `npx prisma db seed`
 *
 * Senhas iniciais: colaboradores `12345`; PRESTEI `prestei2026*` (trocar após o primeiro acesso).
 */
import { PrismaClient } from "@prisma/client";
import {
  PERMISSAO_JSON_ADMIN,
  PERMISSAO_JSON_ADVOGADO,
  PERMISSAO_JSON_ATENDENTE,
} from "../src/server/services/permissions/seeds";
import { extrairIdGoogleDocumento } from "../src/server/services/minutas/google-document";
import { MINUTA_PADRAO_FABRICA_ID } from "../src/server/services/minutas/ids";

const prisma = new PrismaClient();

/** bcrypt de `12345` — alinhado a `SENHA_DEMONSTRACAO` em desenvolvimento. */
const SENHA_INICIAL_HASH = "$2b$12$i28E0e.k2Ld.FSrys.myW.0bPQ/a9quiTz07iVchW67QFbPQN1gie";

/** bcrypt de `prestei2026*` — conta administrativa Prestei. */
const SENHA_PRESTEI_HASH = "$2b$12$xQjN8IDIGP.9koICKnuNGuhUKPhLfANDS31Oaw7eSO.VpTah5POry";

function hashSenhaInicialUsuario(code: string) {
  return code === "PRESTEI" ? SENHA_PRESTEI_HASH : SENHA_INICIAL_HASH;
}

const ROLES = [
  {
    id: 1,
    name: "Administrador",
    description: "Cadastros, relatórios, exportações e correção de registros.",
    permissionJson: PERMISSAO_JSON_ADMIN,
    active: true,
  },
  {
    id: 2,
    name: "Atendente",
    description: "Registra atendimentos e acompanha os próprios retornos.",
    permissionJson: PERMISSAO_JSON_ATENDENTE,
    active: true,
  },
  {
    id: 3,
    name: "Advogado",
    description: "Consulta relatórios e o histórico dos condomínios sob sua responsabilidade.",
    permissionJson: PERMISSAO_JSON_ADVOGADO,
    active: true,
  },
] as const;

const USERS = [
  {
    id: 1,
    code: "MILENA",
    reCode: "RE-10001",
    roleId: 1,
    name: "Milena Oliveira Silva",
    phone: "75999651216 / 71983837171",
    email: "dcjorgeadv@gmail.com",
  },
  {
    id: 2,
    code: "RAQUEL",
    reCode: "RE-10002",
    roleId: 2,
    name: "Raquel Elaine de Jesus Santos",
    phone: "75999651216 / 71983837171",
    email: "dcjorgeadv@gmail.com",
  },
  {
    id: 3,
    code: "TATIANE",
    reCode: "RE-10003",
    roleId: 2,
    name: "Tatiane Trindade Silva",
    phone: "75999651216 / 71983837171",
    email: "dcjorgeadv@gmail.com",
  },
  {
    id: 4,
    code: "TIFANE",
    reCode: "RE-10004",
    roleId: 2,
    name: "Tifane Mikelly da Silva Brandão",
    phone: "75999651216 / 71983837171",
    email: "dcjorgeadv@gmail.com",
  },
  {
    id: 5,
    code: "PRESTEI",
    reCode: "RE-10005",
    roleId: 1,
    name: "Prestei",
    phone: null,
    email: null,
  },
] as const;

/** Modelo oficial do escritório (Google Docs). */
const MINUTA_PADRAO_LINK_GOOGLE_DOCS =
  "https://docs.google.com/document/d/1gG6O_Z1FVy4hoC50hVZneqGBCpBSJ5OLZ11LOI1vMWo/edit?tab=t.0#heading=h.29x31zblnvd1";

const MINUTA_PADRAO_GOOGLE_DOCUMENT_ID = extrairIdGoogleDocumento(MINUTA_PADRAO_LINK_GOOGLE_DOCS);
if (!MINUTA_PADRAO_GOOGLE_DOCUMENT_ID) {
  throw new Error("Link da minuta padrão inválido no seed.");
}

async function alinharSequences() {
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('role', 'id'), GREATEST((SELECT MAX(id) FROM role), 1))`,
  );
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('"user"', 'id'), GREATEST((SELECT MAX(id) FROM "user"), 1))`,
  );
}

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

  for (const user of USERS) {
    const password = hashSenhaInicialUsuario(user.code);
    await prisma.user.upsert({
      where: { id: user.id },
      create: {
        ...user,
        password,
        active: true,
      },
      update: {
        code: user.code,
        reCode: user.reCode,
        roleId: user.roleId,
        name: user.name,
        phone: user.phone,
        email: user.email,
        password,
        active: true,
      },
    });
  }

  await prisma.agreementMinutaTemplate.upsert({
    where: { id: MINUTA_PADRAO_FABRICA_ID },
    create: {
      id: MINUTA_PADRAO_FABRICA_ID,
      title: "Termo de acordo extrajudicial e confissão de dívida",
      type: "termo_acordo_extrajudicial",
      googleDocumentId: MINUTA_PADRAO_GOOGLE_DOCUMENT_ID,
      isDefault: true,
      createdById: 1,
    },
    update: {
      title: "Termo de acordo extrajudicial e confissão de dívida",
      type: "termo_acordo_extrajudicial",
      googleDocumentId: MINUTA_PADRAO_GOOGLE_DOCUMENT_ID,
      isDefault: true,
    },
  });

  await alinharSequences();
  console.log(
    `Seed OK: ${ROLES.length} cargos, ${USERS.length} colaboradores, minuta padrão (Google Docs).`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());