import fs from "fs";
import path from "path";

const root = path.resolve(import.meta.dirname, "..");

const keyMap = [
  ["operationalSituationChangedAt", "situacao_operacional_alterada_em"],
  ["operationalSituationUserId", "usuario_situacao_operacional_id"],
  ["negotiationQueueByUserId", "fila_negociacao_por_usuario_id"],
  ["prescriptionJustification", "justificativa_prescricao"],
  ["delinquencyTrackingDays", "dias_rastreamento_inadimplencia"],
  ["responsibleLawyerUserId", "advogado_responsavel_id"],
  ["legalAssumptionReferralId", "assuncao_juridica_encaminhamento_id"],
  ["legalAssumptionByUserId", "assuncao_juridica_por_usuario_id"],
  ["valuesApprovedByUserId", "valores_aprovados_por_id"],
  ["valuesDefinedByUserId", "valores_definidos_por_id"],
  ["agreementConfirmedById", "acordo_confirmado_por_id"],
  ["documentsSentByUserId", "documents_sent_by_id"],
  ["condoBoletosSentByUserId", "condo_boletos_sent_by_id"],
  ["originalAmountRecorded", "valor_original_registrado"],
  ["negotiatedAmountAllocated", "valor_negociado_alocado"],
  ["confirmedPaidAmount", "valor_pago_confirmado"],
  ["disparoWhatsappAtivo", "disparo_whatsapp_ativo"],
  ["previousAttendantId", "anterior_atendente_id"],
  ["returnCompletedById", "retorno_concluido_por_id"],
  ["operationalSituation", "situacao_operacional"],
  ["collectionStatus", "situacao"],
  ["responsiblePartyId", "responsavel_id"],
  ["delinquencySituation", "situacao_inadimplencia"],
  ["prescriptionUserId", "usuario_prescricao_id"],
  ["originalDebtAmount", "valor_divida_original"],
  ["updatedDebtAmount", "valor_divida_atualizada"],
  ["maxDiscountPercent", "desconto_maximo_percent"],
  ["confirmedByUserId", "confirmado_por_usuario_id"],
  ["approvedByUserId", "aprovado_por_usuario_id"],
  ["negotiationQueueAt", "fila_negociacao_em"],
  ["agreementConfirmedAt", "acordo_confirmado_em"],
  ["minutaGoogleDocumentId", "minuta_id_documento_google"],
  ["minutaGoogleDocumentAt", "minuta_google_document_em"],
  ["issuedAmountsJson", "valores_emitidos_json"],
  ["previousSituation", "situacao_anterior"],
  ["destinationLabel", "rotulo_destino"],
  ["proofReference", "referencia_comprovante"],
  ["contextSummary", "resumo_contexto"],
  ["fileReference", "referencia_arquivo"],
  ["internalNotes", "observacao_interna"],
  ["changedFields", "campos_alterados"],
  ["previousData", "dados_anteriores"],
  ["installmentCount", "quantidade_parcelas"],
  ["templateVariables", "variaveis_template"],
  ["googleDocumentId", "id_documento_google"],
  ["condominiumsJson", "condominios_json"],
  ["remainingBalance", "saldo_restante"],
  ["discountGranted", "desconto_concedido"],
  ["responsibleUserId", "usuario_responsavel_id"],
  ["legalReferralId", "encaminhamento_juridico_id"],
  ["analysisTarget", "alvo_analise"],
  ["idempotencyKey", "chave_idempotencia"],
  ["identification", "identificacao"],
  ["externalId", "identificador_externo"],
  ["originalAmount", "valor_original"],
  ["updatedAmount", "valor_atualizado"],
  ["plannedAmount", "valor_previsto"],
  ["proposedAmount", "valor_proposto"],
  ["downPaymentAmount", "valor_entrada"],
  ["permissionJson", "permissao_json"],
  ["approvalUserId", "usuario_aprovacao_id"],
  ["formalizedById", "formalizado_por_id"],
  ["registeredById", "registrado_por_id"],
  ["openedByUserId", "usuario_abertura_id"],
  ["closedByUserId", "usuario_encerramento_id"],
  ["createdById", "criado_por_id"],
  ["updatedById", "atualizado_por_id"],
  ["recordCount", "quantidade_registros"],
  ["importedCount", "quantidade_importados"],
  ["updatedCount", "quantidade_atualizados"],
  ["ignoredCount", "quantidade_ignorados"],
  ["errorCount", "quantidade_erros"],
  ["condominiumId", "condominio_id"],
  ["installmentId", "parcela_id"],
  ["proposalId", "proposta_id"],
  ["referralId", "encaminhamento_id"],
  ["debtIdsJson", "debito_ids_json"],
  ["lawyersJson", "advogados_json"],
  ["personType", "tipo_pessoa"],
  ["linkType", "tipo_vinculo"],
  ["valueSource", "fonte_valores"],
  ["paymentDate", "data_pagamento"],
  ["returnCompletedAt", "retorno_concluido_em"],
  ["nextActionAt", "data_proxima_acao"],
  ["maxInstallments", "parcelas_maximas"],
  ["unitStatusBefore", "situacao_unidade_antes"],
  ["unitStatusAfter", "situacao_unidade_depois"],
  ["holderName", "nome_titular"],
  ["condominiumName", "nome_condominio"],
  ["unitLabel", "rotulo_unidade"],
  ["overdueDays", "dias_atraso"],
  ["debtReference", "referencia_debito"],
  ["responsePayload", "payload_resposta"],
  ["lastLoginAt", "ultimo_acesso_em"],
  ["lastUsedAt", "ultimo_uso_em"],
  ["assignedById", "atribuido_por_id"],
  ["attendantId", "atendente_id"],
  ["approvedTerms", "termos_aprovados"],
  ["assignedAt", "atribuido_em"],
  ["cancelledAt", "cancelado_em"],
  ["formalizedAt", "formalizado_em"],
  ["homologatedAt", "homologado_em"],
  ["homologatedById", "homologated_by_id"],
  ["forwardedById", "forwarded_by_id"],
  ["confirmationById", "confirmation_by_id"],
  ["importedAt", "data_importacao"],
  ["registeredAt", "registrado_em"],
  ["prescribedAt", "prescrito_em"],
  ["referredAt", "encaminhado_em"],
  ["forwardedAt", "encaminhado_em"],
  ["documentsSentAt", "documentos_enviados_em"],
  ["confirmationAt", "confirmacao_em"],
  ["condoBoletosSentAt", "boletos_condominio_enviados_em"],
  ["legalAssumptionAt", "assuncao_juridica_em"],
  ["decidedAt", "decidido_em"],
  ["readAt", "lida_em"],
  ["settledAt", "quitado_em"],
  ["generatedAt", "gerado_em"],
  ["sentAt", "enviado_em"],
  ["startedOn", "inicio_em"],
  ["endedOn", "fim_em"],
  ["recipientId", "destinatario_id"],
  ["entityType", "entidade_tipo"],
  ["fieldName", "campo"],
  ["previousValue", "valor_anterior"],
  ["newValue", "valor_novo"],
  ["linkId", "vinculo_id"],
  ["fcmToken", "token_fcm"],
  ["recordId", "registro_id"],
  ["userAgent", "agente_usuario"],
  ["lawyerName", "advogado_responsavel"],
  ["processId", "processo_id"],
  ["fileName", "arquivo"],
  ["unitId", "unidade_id"],
  ["debtId", "debito_id"],
  ["roleId", "cargo_id"],
  ["batchId", "lote_id"],
  ["zipCode", "cep"],
  ["reference", "referencia"],
  ["dueDate", "data_vencimento"],
  ["paidAmount", "valor_pago"],
  ["paidAt", "data_pagamento"],
  ["nextAction", "proxima_acao"],
  ["isDefault", "padrao"],
  ["reCode", "codigo_re"],
  ["taxId", "cpf_cnpj"],
  ["documentsSentAt", "documentos_enviados_em"],
  ["occurredAt", "data_hora"],
  ["startedAt", "iniciado_em"],
  ["closedAt", "encerrado_em"],
  ["createdAt", "criado_em"],
  ["updatedAt", "atualizado_em"],
  ["changedAt", "alterado_em"],
  ["approvedAt", "aprovado_em"],
  ["userId", "usuario_id"],
];

function walk(dir, files = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, files);
    else if (ent.name.endsWith(".ts")) files.push(p);
  }
  return files;
}

const prismaServiceFiles = walk(path.join(root, "src/server/services")).filter((f) =>
  fs.readFileSync(f, "utf8").includes("prisma."),
);

const files = [
  ...walk(path.join(root, "src/server/repositories")),
  path.join(root, "prisma/seed.ts"),
  ...prismaServiceFiles,
];

function transform(content, file) {
  let out = content;
  for (const [from, to] of keyMap) {
    out = out.replace(new RegExp(`\\b${from}:`, "g"), `${to}:`);
    out = out.replace(new RegExp(`\\b${from},`, "g"), `${to},`);
    out = out.replace(new RegExp(`orderBy: \\{ ${from}:`, "g"), `orderBy: { ${to}:`);
    out = out.replace(new RegExp(`orderBy: \\[\\{ ${from}:`, "g"), `orderBy: [{ ${to}:`);
  }

  // row.field reads from Prisma results (identity, condominium external id)
  const rowFieldMap = [
    ["row.code", "row.codigo"],
    ["row.name", "row.nome"],
    ["row.phone", "row.telefone"],
    ["row.password", "row.senha"],
    ["row.avatar", "row.foto_perfil"],
    ["row.active", "row.ativo"],
    ["row.reCode", "row.codigo_re"],
    ["row.roleId", "row.cargo_id"],
    ["row.lastLoginAt", "row.ultimo_acesso_em"],
    ["row.externalId", "row.identificador_externo"],
    ["row.lawyersJson", "row.advogados_json"],
    ["row.administrator", "row.administradora"],
    ["row.delinquencyTrackingDays", "row.dias_rastreamento_inadimplencia"],
    ["row.issuedAmountsJson", "row.valores_emitidos_json"],
    ["row.condominiumId", "row.condominio_id"],
    ["row.identification", "row.identificacao"],
    ["row.collectionStatus", "row.situacao"],
    ["row.status", "row.situacao_unidade"],
    ["row.debtId", "row.debito_id"],
    ["item.debtId", "item.debito_id"],
    ["linha.originalAmount", "linha.valor_original"],
    ["linha.updatedAmount", "linha.valor_atualizado"],
    ["linha.operationalSituation", "linha.situacao_operacional"],
  ];
  if (
    file.includes("repositories") ||
    file.includes("mappers") ||
    file.includes("seed.ts") ||
    file.includes("minutas") ||
    file.includes("integracao-whatsapp") ||
    file.includes("advogado-condominios")
  ) {
    for (const [from, to] of rowFieldMap) {
      out = out.split(from).join(to);
    }
  }

  // unidade prisma fields
  if (file.includes("unit-repository") || file.includes("catalog-bulk-persist")) {
    out = out.replace(/situacao_unidade: item\.status/g, "situacao_unidade: item.status");
    out = out.replace(/(\s+)status: item\.status,/g, "$1situacao_unidade: item.status,");
  }

  // condominio prisma situacao (not domain status key in create - use situacao for prisma)
  if (file.includes("condominium-repository") || file.includes("catalog-bulk-persist")) {
    out = out.replace(/status: item\.status === "Inativo"/g, 'situacao: item.status === "Inativo"');
    out = out.replace(/status: base\.status/g, "situacao: base.situacao");
    out = out.replace(/situacao: item\.status === "Inativo" \? "Inativo" : "Ativo"/g,
      'situacao: item.status === "Inativo" ? "Inativo" : "Ativo"');
    out = out.replace(/nome: item\.nome,\s+identificador_externo[\s\S]*?status: item\.status/g, (m) =>
      m.replace(/status: item\.status/g, 'situacao: item.status === "Inativo" ? "Inativo" : "Ativo"'),
    );
  }

  // debito prisma situacao for debt status field (not operational)
  if (file.includes("debt-repository") || file.includes("catalog-bulk-persist")) {
    out = out.replace(/situacao: item\.status,/g, "situacao: item.status,");
    out = out.replace(/status: item\.status,/g, "situacao: item.status,");
  }

  // import status -> situacao
  if (file.includes("import-repository") || file.includes("catalog-bulk-persist")) {
    out = out.replace(/status: item\.status/g, "situacao: item.status");
  }

  out = out.replace(/include:\s*\{\s*role:\s*true/g, "include: { cargo: true");
  out = out.replace(/row\.role\b/g, "row.cargo");
  out = out.replace(/\.role\.permissionJson/g, ".cargo.permissao_json");
  out = out.replace(/Prisma\.NegotiationProposalUpdateInput/g, "Prisma.proposta_negociacaoUpdateInput");
  out = out.replace(/legalAssumptionBy:/g, "assuncao_juridica_por:");
  out = out.replace(/legalAssumptionReferral:/g, "assuncao_juridica_encaminhamento:");
  out = out.replace(/responsibleLawyer:/g, "advogado_responsavel:");

  // audit list where (prisma fields)
  if (file.includes("audit-repository")) {
    out = out.replace(/where\.entity/g, "where.entidade");
    out = out.replace(/where\.action/g, "where.acao");
    out = out.replace(/where\.userId/g, "where.usuario_id");
    out = out.replace(/orderBy: \{ occurredAt:/g, "orderBy: { data_hora:");
    out = out.replace(/userId: input\.userId/g, "usuario_id: input.userId");
    out = out.replace(/entity: input\.entity/g, "entidade: input.entity");
    out = out.replace(/recordId: input\.recordId/g, "registro_id: input.recordId");
    out = out.replace(/action: input\.action/g, "acao: input.action");
    out = out.replace(/previousData:/g, "dados_anteriores:");
    out = out.replace(/newData:/g, "dados_novos:");
    out = out.replace(/changedFields:/g, "campos_alterados:");
    out = out.replace(/userAgent: input\.userAgent/g, "agente_usuario: input.userAgent");
    out = out.replace(/occurredAt: new Date\(\)/g, "data_hora: new Date()");
  }

  // app settings
  if (file.includes("app-setting-repository")) {
    out = out.replace(/where: \{ key/g, "where: { chave");
    out = out.replace(/create: \{ key/g, "create: { chave");
    out = out.replace(/update: \{ value/g, "update: { valor");
    out = out.replace(/value:/g, "valor:");
    out = out.replace(/row\.value/g, "row.valor");
  }

  if (file.includes("catalog-bulk-persist")) {
    out = out.replace(/unitId: item\.unidade_id/g, "unidade_id: item.unidadeId");
    out = out.replace(/unidade_id: item\.unidade_id/g, "unidade_id: item.unidadeId");
  }

  if (file.includes("debt-operational-situation-repository")) {
    out = out.replace(
      '@/data/catalogo"',
      '@/lib/debitos/operational-situation"; import { SITUACAO_INADIMPLENCIA_ATIVA } from "@/data/catalogo"',
    );
    out = out.replace(/SITUACAO_OPERACIONAL_EM_ABERTO.*from "@\/data\/catalogo"/, "");
  }

  return out;
}

let changed = 0;
for (const file of [...new Set(files)]) {
  if (!fs.existsSync(file)) continue;
  const before = fs.readFileSync(file, "utf8");
  const after = transform(before, file);
  if (after !== before) {
    fs.writeFileSync(file, after);
    changed++;
    console.log(path.relative(root, file));
  }
}
console.log(`Field codemod: ${changed} files`);