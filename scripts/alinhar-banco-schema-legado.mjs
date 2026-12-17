#!/usr/bin/env node
/**
 * Migra bancos criados com tabelas em inglês (role, user, debt…) para o schema
 * Prisma atual (cargo, usuario, debito…). Preserva dados. Idempotente.
 *
 * Uso: npm run db:alinhar-legado
 */
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const renomearColunas = [
  ["user", "avatar", "foto_perfil"],
  ["condominium", "status", "situacao"],
  ["condominium", "delinquency_tracking_days", "dias_rastreamento_inadimplencia"],
  ["condominium", "issued_amounts_json", "valores_emitidos_json"],
  ["unit", "status", "situacao_unidade"],
  ["responsible_party", "whatsapp", "telefone_whatsapp"],
  ["debt", "status", "situacao"],
  ["import", "status", "situacao"],
  ["audit_log", "user_agent", "agente_usuario"],
  ["service_ticket", "status", "situacao"],
  ["legal_case_referral", "status", "situacao"],
  ["negotiation_proposal", "status", "situacao"],
  ["negotiation_proposal", "negotiation_queue_at", "fila_negociacao_em"],
  ["negotiation_proposal", "negotiation_queue_by_user_id", "fila_negociacao_por_usuario_id"],
  ["negotiation_proposal", "legal_assumption_at", "assuncao_juridica_em"],
  ["negotiation_proposal", "legal_assumption_by_user_id", "assuncao_juridica_por_usuario_id"],
  ["negotiation_proposal", "legal_assumption_referral_id", "assuncao_juridica_encaminhamento_id"],
  ["negotiation_proposal", "documents_sent_at", "documentos_enviados_em"],
  ["negotiation_proposal", "documents_sent_by_id", "documentos_enviados_por_id"],
  ["negotiation_proposal", "confirmation_at", "confirmacao_em"],
  ["negotiation_proposal", "confirmation_by_id", "confirmacao_por_id"],
  ["negotiation_proposal", "condo_boletos_sent_at", "boletos_condominio_enviados_em"],
  ["negotiation_proposal", "condo_boletos_sent_by_id", "boletos_condominio_enviados_por_id"],
  ["negotiation_proposal", "forwarded_at", "encaminhado_em"],
  ["negotiation_proposal", "forwarded_by_id", "encaminhado_por_id"],
  ["negotiation_proposal", "homologated_at", "homologado_em"],
  ["negotiation_proposal", "homologated_by_id", "homologado_por_id"],
  ["negotiation_next_step_decision", "proposal_id", "proposta_id"],
  ["negotiation_next_step_decision", "decided_at", "decidido_em"],
  ["negotiation_next_step_decision", "action", "acao"],
  ["negotiation_next_step_decision", "analysis_target", "alvo_analise"],
  ["negotiation_next_step_decision", "destination_label", "rotulo_destino"],
  ["negotiation_next_step_decision", "responsible_user_id", "usuario_responsavel_id"],
  ["negotiation_next_step_decision", "legal_referral_id", "encaminhamento_juridico_id"],
  ["negotiation_next_step_decision", "notes", "observacoes"],
  ["negotiation_next_step_decision", "idempotency_key", "chave_idempotencia"],
  ["debt_settlement", "debt_id", "debito_id"],
  ["debt_settlement", "unit_id", "unidade_id"],
  ["debt_settlement", "settled_at", "quitado_em"],
  ["debt_settlement", "paid_amount", "valor_pago"],
  ["debt_settlement", "proposal_id", "proposta_id"],
  ["debt_settlement", "confirmed_by_user_id", "confirmado_por_usuario_id"],
  ["debt_settlement", "unit_situation_before", "situacao_unidade_antes"],
  ["debt_settlement", "unit_situation_after", "situacao_unidade_depois"],
  ["debt_settlement", "source", "origem"],
  ["debt_settlement", "notes", "observacoes"],
  ["user_push_token", "fcm_token", "token_fcm"],
  ["user_push_token", "user_agent", "agente_usuario"],
  ["agreement_minuta_template", "google_document_id", "id_documento_google"],
  ["whatsapp_disparo_lote", "status", "situacao"],
  ["whatsapp_disparo_item", "status", "situacao"],
];

const adicionarColunas = [
  `ALTER TABLE condominium ADD COLUMN IF NOT EXISTS disparo_whatsapp_connection_id VARCHAR(64)`,
  `ALTER TABLE debt ADD COLUMN IF NOT EXISTS honorarios DECIMAL(12,2)`,
  `ALTER TABLE negotiation_proposal ADD COLUMN IF NOT EXISTS minuta_id_documento_google VARCHAR(128)`,
  `ALTER TABLE negotiation_proposal ADD COLUMN IF NOT EXISTS minuta_google_document_em TIMESTAMP(3)`,
];

const renomearTabelas = [
  ["agreement_installment", "acordo_parcela"],
  ["agreement_minuta_template", "acordo_modelo_minuta"],
  ["agreement_payment", "acordo_pagamento"],
  ["app_setting", "configuracao_app"],
  ["audit_log", "log_auditoria"],
  ["collection_assignment", "atribuicao_cobranca"],
  ["condominium", "condominio"],
  ["debt_operational_situation_change", "debito_hist_situacao"],
  ["debt_settlement", "quitacao_debito"],
  ["debt", "debito"],
  ["import", "importacao"],
  ["internal_notification", "notificacao_interna"],
  ["lawyer_negotiation_rule", "regra_negociacao_advogado"],
  ["legal_case_referral", "encaminhamento_juridico"],
  ["legal_document", "documento_juridico"],
  ["negotiation_next_step_decision", "negociacao_proximo_passo"],
  ["negotiation_proposal_debt_financial_change", "proposta_debito_hist_fin"],
  ["negotiation_proposal_debt", "proposta_negociacao_debito"],
  ["negotiation_proposal", "proposta_negociacao"],
  ["notification_failure", "falha_notificacao"],
  ["responsible_party", "responsavel"],
  ["service_ticket", "atendimento"],
  ["unit_delinquency_period", "unidade_periodo_inadimplencia"],
  ["unit_responsible_party", "unidade_responsavel"],
  ["unit", "unidade"],
  ["user_push_token", "usuario_token_push"],
  ["user", "usuario"],
  ["role", "cargo"],
];

const filhosProposta = [
  ["agreement_installment", "proposta_id", "CASCADE"],
  ["agreement_payment", "proposta_id", "CASCADE"],
  ["negotiation_proposal_debt", "proposta_id", "CASCADE"],
  ["negotiation_proposal_debt_financial_change", "proposta_id", "CASCADE"],
  ["debt_settlement", "proposal_id", "SET NULL"],
  ["negotiation_next_step_decision", "proposal_id", "CASCADE"],
];

function q(ident) {
  return `"${ident.replaceAll('"', '""')}"`;
}

function camposDoSchema() {
  const texto = fs.readFileSync("prisma/schema.prisma", "utf8");
  const escalares = new Set(["String", "Int", "Boolean", "DateTime", "Decimal", "Json", "Float", "BigInt", "Bytes"]);
  const modelos = new Map();
  let atual = null;
  for (const linha of texto.split("\n")) {
    const modelo = linha.match(/^model (\w+) /);
    if (modelo) {
      atual = modelo[1];
      modelos.set(atual, []);
      continue;
    }
    if (atual && linha.startsWith("}")) {
      atual = null;
      continue;
    }
    if (!atual || linha.includes("[]")) continue;
    const campo = linha.match(/^\s+(\w+)\s+(\w+)\??(?:\s|@|$)/);
    if (!campo || !escalares.has(campo[2])) continue;
    modelos.get(atual).push(campo[1]);
  }
  return modelos;
}

async function sql(tx, comando) {
  await tx.$executeRawUnsafe(comando);
}

try {
  const [estado] = await prisma.$queryRawUnsafe(`
    SELECT
      to_regclass('public.cargo') IS NOT NULL AS tem_cargo,
      to_regclass('public.role') IS NOT NULL AS tem_role
  `);
  if (estado.tem_cargo) {
    console.log("Banco já alinhado (tabela cargo existe).");
    process.exit(0);
  }
  if (!estado.tem_role) {
    console.error(
      "Nem cargo nem role no banco. Para banco novo: npx prisma migrate deploy && npm run db:seed",
    );
    process.exit(1);
  }

  await prisma.$transaction(
    async (tx) => {
      const propostas = await tx.$queryRawUnsafe(`SELECT id FROM negotiation_proposal`);
      if (propostas.length > 1) {
        throw new Error("há mais de uma proposta com id UUID; conversão manual necessária");
      }
      const idAntigo = propostas[0]?.id ?? null;

      for (const [tabela, coluna] of filhosProposta) {
        const divergentes = await tx.$queryRawUnsafe(
          `SELECT ${q(coluna)} AS v FROM ${q(tabela)} WHERE ${q(coluna)} IS NOT NULL AND ${q(coluna)} IS DISTINCT FROM $1`,
          idAntigo,
        );
        if (divergentes.length > 0) {
          throw new Error(`${tabela}.${coluna} referencia proposta inesperada`);
        }
      }

      const fks = await tx.$queryRawUnsafe(`
        SELECT con.conname AS nome, src.relname AS tabela
        FROM pg_constraint con
        JOIN pg_class src ON src.oid = con.conrelid
        JOIN pg_class dst ON dst.oid = con.confrelid
        JOIN pg_namespace n ON n.oid = src.relnamespace
        WHERE n.nspname = 'public' AND con.contype = 'f' AND dst.relname = 'negotiation_proposal'
      `);
      for (const fk of fks) {
        await sql(tx, `ALTER TABLE ${q(fk.tabela)} DROP CONSTRAINT ${q(fk.nome)}`);
      }

      if (idAntigo) {
        await tx.$executeRawUnsafe(`UPDATE negotiation_proposal SET id = '1' WHERE id = $1`, idAntigo);
        for (const [tabela, coluna] of filhosProposta) {
          await tx.$executeRawUnsafe(
            `UPDATE ${q(tabela)} SET ${q(coluna)} = '1' WHERE ${q(coluna)} = $1`,
            idAntigo,
          );
        }
      }

      await sql(tx, `ALTER TABLE negotiation_proposal ALTER COLUMN id TYPE INTEGER USING id::integer`);
      for (const [tabela, coluna] of filhosProposta) {
        await sql(
          tx,
          `ALTER TABLE ${q(tabela)} ALTER COLUMN ${q(coluna)} TYPE INTEGER USING ${q(coluna)}::integer`,
        );
      }
      await sql(tx, `CREATE SEQUENCE IF NOT EXISTS proposta_negociacao_id_seq`);
      await sql(
        tx,
        `ALTER TABLE negotiation_proposal ALTER COLUMN id SET DEFAULT nextval('proposta_negociacao_id_seq')`,
      );
      await sql(tx, `ALTER SEQUENCE proposta_negociacao_id_seq OWNED BY negotiation_proposal.id`);
      await tx.$queryRawUnsafe(
        `SELECT setval('proposta_negociacao_id_seq', GREATEST((SELECT COALESCE(MAX(id), 1) FROM negotiation_proposal), 1))`,
      );

      for (const [tabela, coluna, onDelete] of filhosProposta) {
        await sql(
          tx,
          `ALTER TABLE ${q(tabela)} ADD CONSTRAINT ${q(`${tabela}_${coluna}_fkey`)} FOREIGN KEY (${q(coluna)}) REFERENCES negotiation_proposal(id) ON DELETE ${onDelete}`,
        );
      }

      for (const comando of adicionarColunas) await sql(tx, comando);
      for (const [tabela, de, para] of renomearColunas) {
        await sql(tx, `ALTER TABLE ${q(tabela)} RENAME COLUMN ${q(de)} TO ${q(para)}`);
      }
      for (const [de, para] of renomearTabelas) {
        await sql(tx, `ALTER TABLE ${q(de)} RENAME TO ${q(para)}`);
      }

      const colunas = await tx.$queryRawUnsafe(`
        SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'
      `);
      const porTabela = new Map();
      for (const coluna of colunas) {
        const lista = porTabela.get(coluna.table_name) ?? new Set();
        lista.add(coluna.column_name);
        porTabela.set(coluna.table_name, lista);
      }
      const faltando = [];
      for (const [modelo, campos] of camposDoSchema()) {
        const existentes = porTabela.get(modelo);
        if (!existentes) {
          faltando.push(`${modelo} (tabela ausente)`);
          continue;
        }
        for (const campo of campos) {
          if (!existentes.has(campo)) faltando.push(`${modelo}.${campo}`);
        }
      }
      if (faltando.length > 0) {
        throw new Error(`schema ainda divergente: ${faltando.join(", ")}`);
      }
    },
    { timeout: 120000, maxWait: 10000 },
  );

  console.log("Banco legado alinhado ao schema Prisma atual.");
} finally {
  await prisma.$disconnect();
}