/**
 * Seed inicial do banco — única fonte de cargos de fábrica e colaboradores iniciais.
 * Executar: `npx prisma db seed`
 *
 * Senha inicial de todos os usuários: `danieljorge*2026*` (trocar após o primeiro acesso).
 */
import { PrismaClient } from "@prisma/client";
import {
  PERMISSAO_JSON_ADMIN,
  PERMISSAO_JSON_ADVOGADO,
  PERMISSAO_JSON_ATENDENTE,
} from "../src/server/services/permissions/seeds";
import { extrairIdGoogleDocumento } from "../src/server/services/minutas/google-document";
import { MINUTA_PADRAO_FABRICA_ID } from "../src/server/services/minutas/ids";
import {
  CHAVE_APP_SETTING_DISTRIBUICAO_AUTOMATICA,
  CONFIG_DISTRIBUICAO_AUTOMATICA_PADRAO,
} from "../src/server/services/distribution/automatic-config";
import {
  CHAVE_APP_SETTING_CONEXAO_WHATSAPP_PADRAO,
  conexaoWhatsappPadraoFabrica,
} from "../src/server/services/integracao-whatsapp-externa/seeds";

const prisma = new PrismaClient();

/** bcrypt de `danieljorge*2026*` — senha inicial de todos os colaboradores do seed. */
const SENHA_INICIAL_HASH = "$2b$12$02HlcpDKR2.ju3uvsNaXsuVkUen70wIYX2CKMDelmtPEXPe33KrKm";

const ROLES = [
  {
    id: 1,
    nome: "Administrador",
    descricao: "Cadastros, relatórios, exportações e correção de registros.",
    permissao_json: PERMISSAO_JSON_ADMIN,
    ativo: true,
  },
  {
    id: 2,
    nome: "Atendente",
    descricao: "Registra atendimentos e acompanha os próprios retornos.",
    permissao_json: PERMISSAO_JSON_ATENDENTE,
    ativo: true,
  },
  {
    id: 3,
    nome: "Advogado",
    descricao: "Consulta relatórios e o histórico dos condomínios sob sua responsabilidade.",
    permissao_json: PERMISSAO_JSON_ADVOGADO,
    ativo: true,
  },
] as const;

const USERS = [
  {
    id: 1,
    codigo: "MILENA",
    codigo_re: "RE-10001",
    cargo_id: 1,
    nome: "Milena Oliveira Silva",
    telefone: null,
    email: null,
  },
  {
    id: 2,
    codigo: "RAQUEL",
    codigo_re: "RE-10002",
    cargo_id: 2,
    nome: "Raquel Elaine de Jesus Santos",
    telefone: null,
    email: null,
  },
  {
    id: 3,
    codigo: "TATIANE",
    codigo_re: "RE-10003",
    cargo_id: 2,
    nome: "Tatiane Trindade Silva",
    telefone: null,
    email: null,
  },
  {
    id: 4,
    codigo: "TIFANE",
    codigo_re: "RE-10004",
    cargo_id: 2,
    nome: "Tifane Mikelly da Silva Brandão",
    telefone: null,
    email: null,
  },
  {
    id: 5,
    codigo: "PRESTEI",
    codigo_re: "RE-10005",
    cargo_id: 1,
    nome: "Prestei",
    telefone: null,
    email: null,
  },
] as const;

/** Modelo oficial do escritório (Google Docs). */
const MINUTA_PADRAO_LINK_GOOGLE_DOCS =
  "https://docs.google.com/document/d/1WGNvfWvoK_hcJEnBDirHDbEXhEzzBS55fADYC8kNANE/edit";

/**
 * URL do Aplicativo da Web (Apps Script `doPost`).
 * Deve ser a mesma de `MINUTA_GOOGLE_SCRIPT_WEB_APP_URL` no `.env` / VPS / secrets do deploy.
 */
const MINUTA_GOOGLE_SCRIPT_WEB_APP_URL =
  "https://script.google.com/macros/s/AKfycbxX5wg3HMBQD7gyfQVVOx6rZZZd_b1wzzjUID-y--dOT-7Y6ONk0-dS1sUOA4QO0GY9Tw/exec";

const MINUTA_PADRAO_GOOGLE_DOCUMENT_ID = extrairIdGoogleDocumento(MINUTA_PADRAO_LINK_GOOGLE_DOCS);
if (!MINUTA_PADRAO_GOOGLE_DOCUMENT_ID) {
  throw new Error("Link da minuta padrão inválido no seed.");
}
if (!MINUTA_GOOGLE_SCRIPT_WEB_APP_URL.includes("/macros/s/") || !MINUTA_GOOGLE_SCRIPT_WEB_APP_URL.endsWith("/exec")) {
  throw new Error("MINUTA_GOOGLE_SCRIPT_WEB_APP_URL inválida no seed.");
}

async function alinharSequences() {
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('cargo', 'id'), GREATEST((SELECT MAX(id) FROM cargo), 1))`,
  );
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('usuario', 'id'), GREATEST((SELECT MAX(id) FROM usuario), 1))`,
  );
}

async function main() {
  for (const role of ROLES) {
    await prisma.cargo.upsert({
      where: { id: role.id },
      create: role,
      update: {
        nome: role.nome,
        descricao: role.descricao,
        permissao_json: role.permissao_json,
        ativo: role.ativo,
      },
    });
  }

  for (const user of USERS) {
    await prisma.usuario.upsert({
      where: { id: user.id },
      create: {
        ...user,
        senha: SENHA_INICIAL_HASH,
        ativo: true,
      },
      update: {
        codigo: user.codigo,
        codigo_re: user.codigo_re,
        cargo_id: user.cargo_id,
        nome: user.nome,
        telefone: user.telefone,
        email: user.email,
        senha: SENHA_INICIAL_HASH,
        ativo: true,
      },
    });
  }

  await prisma.configuracao_app.upsert({
    where: { chave: CHAVE_APP_SETTING_DISTRIBUICAO_AUTOMATICA },
    create: {
      chave: CHAVE_APP_SETTING_DISTRIBUICAO_AUTOMATICA,
      valor: CONFIG_DISTRIBUICAO_AUTOMATICA_PADRAO,
    },
    update: {
      valor: CONFIG_DISTRIBUICAO_AUTOMATICA_PADRAO,
    },
  });

  const conexaoWhatsappPadrao = conexaoWhatsappPadraoFabrica();
  await prisma.configuracao_app.upsert({
    where: { chave: CHAVE_APP_SETTING_CONEXAO_WHATSAPP_PADRAO },
    create: {
      chave: CHAVE_APP_SETTING_CONEXAO_WHATSAPP_PADRAO,
      valor: conexaoWhatsappPadrao,
    },
    update: {
      valor: conexaoWhatsappPadrao,
    },
  });

  await prisma.acordo_modelo_minuta.upsert({
    where: { id: MINUTA_PADRAO_FABRICA_ID },
    create: {
      id: MINUTA_PADRAO_FABRICA_ID,
      titulo: "Termo de acordo extrajudicial e confissão de dívida",
      tipo: "termo_acordo_extrajudicial",
      id_documento_google: MINUTA_PADRAO_GOOGLE_DOCUMENT_ID,
      padrao: true,
      criado_por_id: 1,
    },
    update: {
      titulo: "Termo de acordo extrajudicial e confissão de dívida",
      tipo: "termo_acordo_extrajudicial",
      id_documento_google: MINUTA_PADRAO_GOOGLE_DOCUMENT_ID,
      padrao: true,
    },
  });

  await alinharSequences();
  console.log(
    `Seed OK: ${ROLES.length} cargos, ${USERS.length} colaboradores, minuta padrão (Google Docs), WhatsApp padrão (${conexaoWhatsappPadrao.displayPhone}).`,
  );
  console.log(`Minuta Apps Script (env): MINUTA_GOOGLE_SCRIPT_WEB_APP_URL=${MINUTA_GOOGLE_SCRIPT_WEB_APP_URL}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());