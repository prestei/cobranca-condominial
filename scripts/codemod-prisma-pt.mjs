import fs from "fs";
import path from "path";

const root = path.resolve(import.meta.dirname, "..");

const delegateMap = [
  ["prisma.agreementMinutaTemplate", "prisma.acordo_modelo_minuta"],
  ["prisma.agreementInstallment", "prisma.acordo_parcela"],
  ["prisma.agreementPayment", "prisma.acordo_pagamento"],
  ["prisma.appSetting", "prisma.configuracao_app"],
  ["prisma.auditLog", "prisma.log_auditoria"],
  ["prisma.collectionAssignment", "prisma.atribuicao_cobranca"],
  ["prisma.condominium", "prisma.condominio"],
  ["prisma.debtOperationalSituationChange", "prisma.debito_hist_situacao"],
  ["prisma.debtSettlement", "prisma.quitacao_debito"],
  ["prisma.debt", "prisma.debito"],
  ["prisma.import", "prisma.importacao"],
  ["prisma.internalNotification", "prisma.notificacao_interna"],
  ["prisma.lawyerNegotiationRule", "prisma.regra_negociacao_advogado"],
  ["prisma.legalCaseReferral", "prisma.encaminhamento_juridico"],
  ["prisma.legalDocument", "prisma.documento_juridico"],
  ["prisma.negotiationNextStepDecision", "prisma.negociacao_proximo_passo"],
  ["prisma.negotiationProposalDebtFinancialChange", "prisma.proposta_debito_hist_fin"],
  ["prisma.negotiationProposalDebt", "prisma.proposta_negociacao_debito"],
  ["prisma.negotiationProposal", "prisma.proposta_negociacao"],
  ["prisma.notificationFailure", "prisma.falha_notificacao"],
  ["prisma.responsibleParty", "prisma.responsavel"],
  ["prisma.serviceTicket", "prisma.atendimento"],
  ["prisma.unitDelinquencyPeriod", "prisma.unidade_periodo_inadimplencia"],
  ["prisma.unitResponsibleParty", "prisma.unidade_responsavel"],
  ["prisma.unit", "prisma.unidade"],
  ["prisma.userPushToken", "prisma.usuario_token_push"],
  ["prisma.user", "prisma.usuario"],
  ["prisma.role", "prisma.cargo"],
  ["prisma.whatsappDisparoLote", "prisma.whatsapp_disparo_lote"],
  ["prisma.whatsappDisparoItem", "prisma.whatsapp_disparo_item"],
  ["tx.agreementMinutaTemplate", "tx.acordo_modelo_minuta"],
  ["tx.agreementInstallment", "tx.acordo_parcela"],
  ["tx.agreementPayment", "tx.acordo_pagamento"],
  ["tx.appSetting", "tx.configuracao_app"],
  ["tx.auditLog", "tx.log_auditoria"],
  ["tx.collectionAssignment", "tx.atribuicao_cobranca"],
  ["tx.condominium", "tx.condominio"],
  ["tx.debtOperationalSituationChange", "tx.debito_hist_situacao"],
  ["tx.debtSettlement", "tx.quitacao_debito"],
  ["tx.debt", "tx.debito"],
  ["tx.import", "tx.importacao"],
  ["tx.internalNotification", "tx.notificacao_interna"],
  ["tx.lawyerNegotiationRule", "tx.regra_negociacao_advogado"],
  ["tx.legalCaseReferral", "tx.encaminhamento_juridico"],
  ["tx.legalDocument", "tx.documento_juridico"],
  ["tx.negotiationNextStepDecision", "tx.negociacao_proximo_passo"],
  ["tx.negotiationProposalDebtFinancialChange", "tx.proposta_debito_hist_fin"],
  ["tx.negotiationProposalDebt", "tx.proposta_negociacao_debito"],
  ["tx.negotiationProposal", "tx.proposta_negociacao"],
  ["tx.notificationFailure", "tx.falha_notificacao"],
  ["tx.responsibleParty", "tx.responsavel"],
  ["tx.serviceTicket", "tx.atendimento"],
  ["tx.unitDelinquencyPeriod", "tx.unidade_periodo_inadimplencia"],
  ["tx.unitResponsibleParty", "tx.unidade_responsavel"],
  ["tx.unit", "tx.unidade"],
  ["tx.userPushToken", "tx.usuario_token_push"],
  ["tx.user", "tx.usuario"],
  ["tx.role", "tx.cargo"],
  ["tx.whatsappDisparoLote", "tx.whatsapp_disparo_lote"],
  ["tx.whatsappDisparoItem", "tx.whatsapp_disparo_item"],
];

const prismaTypeMap = [
  ["Prisma.NegotiationProposalUpdateInput", "Prisma.proposta_negociacaoUpdateInput"],
  ["NegotiationProposalUpdateInput", "proposta_negociacaoUpdateInput"],
];

/** Replacements for keys in Prisma create/update/where/select/orderBy objects */
const fieldReplacements = [
  // cargo / usuario
  ["permissionJson", "permissao_json"],
  ["lastLoginAt", "ultimo_acesso_em"],
  ["roleId", "cargo_id"],
  ["reCode", "codigo_re"],
  // condominio
  ["externalId", "identificador_externo"],
  ["lawyersJson", "advogados_json"],
  ["administrator", "administradora"],
  ["zipCode", "cep"],
  ["street", "logradouro"],
  ["delinquencyTrackingDays", "dias_rastreamento_inadimplencia"],
  ["issuedAmountsJson", "valores_emitidos_json"],
  ["disparoWhatsappAtivo", "disparo_whatsapp_ativo"],
  // unidade
  ["condominiumId", "condominio_id"],
  ["identification", "identificacao"],
  ["collectionStatus", "situacao"],
  // responsavel
  ["taxId", "cpf_cnpj"],
  ["personType", "tipo_pessoa"],
  // unidade_responsavel
  ["unitId", "unidade_id"],
  ["responsiblePartyId", "responsavel_id"],
  ["linkType", "tipo_vinculo"],
  // debito
  ["reference", "referencia"],
  ["dueDate", "data_vencimento"],
  ["originalAmount", "valor_original"],
  ["updatedAmount", "valor_atualizado"],
  ["paymentDate", "data_pagamento"],
  ["paidAmount", "valor_pago"],
  ["valueSource", "fonte_valores"],
  ["delinquencySituation", "situacao_inadimplencia"],
  ["prescriptionUserId", "usuario_prescricao_id"],
  ["prescribedAt", "prescrito_em"],
  ["prescriptionJustification", "justificativa_prescricao"],
  ["operationalSituation", "situacao_operacional"],
  ["operationalSituationChangedAt", "situacao_operacional_alterada_em"],
  ["operationalSituationUserId", "usuario_situacao_operacional_id"],
  // importacao
  ["processId", "processo_id"],
  ["fileName", "arquivo"],
  ["recordCount", "quantidade_registros"],
  ["importedCount", "quantidade_importados"],
  ["updatedCount", "quantidade_atualizados"],
  ["ignoredCount", "quantidade_ignorados"],
  ["errorCount", "quantidade_erros"],
  ["internalNotes", "observacao_interna"],
  ["userId", "usuario_id"],
  ["startedAt", "iniciado_em"],
  ["approvalUserId", "usuario_aprovacao_id"],
  ["approvedAt", "aprovado_em"],
  ["importedAt", "data_importacao"],
  // log_auditoria
  ["recordId", "registro_id"],
  ["previousData", "dados_anteriores"],
  ["newData", "dados_novos"],
  ["changedFields", "campos_alterados"],
  ["userAgent", "agente_usuario"],
  ["occurredAt", "data_hora"],
  // atribuicao
  ["attendantId", "atendente_id"],
  ["assignedById", "atribuido_por_id"],
  ["assignedAt", "atribuido_em"],
  ["closedAt", "encerrado_em"],
  ["previousAttendantId", "anterior_atendente_id"],
  // atendimento
  ["occurredAt", "data_hora"],
  ["answered", "respondeu"],
  ["nextActionAt", "data_proxima_acao"],
  ["nextAction", "proxima_acao"],
  ["returnCompletedAt", "retorno_concluido_em"],
  ["returnCompletedById", "retorno_concluido_por_id"],
  // proposta
  ["proposalId", "proposta_id"],
  ["debtId", "debito_id"],
  ["createdAt", "criado_em"],
  ["proposedAmount", "valor_proposto"],
  ["downPaymentAmount", "valor_entrada"],
  ["debtIdsJson", "debito_ids_json"],
  ["agreementConfirmedAt", "acordo_confirmado_em"],
  ["agreementConfirmedById", "acordo_confirmado_por_id"],
  ["approvedTerms", "termos_aprovados"],
  ["responsibleLawyerUserId", "advogado_responsavel_id"],
  ["originalDebtAmount", "valor_divida_original"],
  ["updatedDebtAmount", "valor_divida_atualizada"],
  ["installmentCount", "quantidade_parcelas"],
  ["valuesDefinedByUserId", "valores_definidos_por_id"],
  ["valuesApprovedByUserId", "valores_aprovados_por_id"],
  ["negotiationQueueAt", "fila_negociacao_em"],
  ["negotiationQueueByUserId", "fila_negociacao_por_usuario_id"],
  ["legalAssumptionAt", "assuncao_juridica_em"],
  ["legalAssumptionByUserId", "assuncao_juridica_por_usuario_id"],
  ["legalAssumptionReferralId", "assuncao_juridica_encaminhamento_id"],
  ["documentsSentAt", "documentos_enviados_em"],
  ["documentsSentByUserId", "documents_sent_by_id"],
  ["confirmationAt", "confirmacao_em"],
  ["confirmationByUserId", "confirmation_by_id"],
  ["condoBoletosSentAt", "boletos_condominio_enviados_em"],
  ["condoBoletosSentByUserId", "condo_boletos_sent_by_id"],
  ["forwardedAt", "encaminhado_em"],
  ["forwardedByUserId", "forwarded_by_id"],
  ["homologatedAt", "homologado_em"],
  ["homologatedByUserId", "homologated_by_id"],
  ["minutaGoogleDocumentId", "minuta_id_documento_google"],
  ["minutaGoogleDocumentAt", "minuta_google_document_em"],
  // proposta debito
  ["originalAmountRecorded", "valor_original_registrado"],
  ["negotiatedAmountAllocated", "valor_negociado_alocado"],
  ["discountGranted", "desconto_concedido"],
  ["confirmedPaidAmount", "valor_pago_confirmado"],
  ["remainingBalance", "saldo_restante"],
  ["formalizedAt", "formalizado_em"],
  ["formalizedById", "formalizado_por_id"],
  // next step
  ["decidedAt", "decidido_em"],
  ["analysisTarget", "alvo_analise"],
  ["destinationLabel", "rotulo_destino"],
  ["responsibleUserId", "usuario_responsavel_id"],
  ["legalReferralId", "encaminhamento_juridico_id"],
  ["idempotencyKey", "chave_idempotencia"],
  // parcela / pagamento
  ["plannedAmount", "valor_previsto"],
  ["createdById", "criado_por_id"],
  ["cancelledAt", "cancelado_em"],
  ["installmentId", "parcela_id"],
  ["paidAt", "data_pagamento"],
  ["proofReference", "referencia_comprovante"],
  ["registeredById", "registrado_por_id"],
  // juridico
  ["referredAt", "encaminhado_em"],
  ["lawyerName", "advogado_responsavel"],
  ["contextSummary", "resumo_contexto"],
  ["updatedById", "atualizado_por_id"],
  ["referralId", "encaminhamento_id"],
  ["fileReference", "referencia_arquivo"],
  ["registeredAt", "registrado_em"],
  // notificacao
  ["recipientId", "destinatario_id"],
  ["entityType", "entidade_tipo"],
  ["readAt", "lida_em"],
  // quitacao
  ["settledAt", "quitado_em"],
  ["proposalId", "proposta_id"],
  ["confirmedByUserId", "confirmado_por_usuario_id"],
  ["unitStatusBefore", "situacao_unidade_antes"],
  ["unitStatusAfter", "situacao_unidade_depois"],
  // hist situacao debito
  ["previousSituation", "situacao_anterior"],
  ["newSituation", "situacao_nova"],
  ["changedAt", "alterado_em"],
  // periodo inadimplencia
  ["startedOn", "inicio_em"],
  ["endedOn", "fim_em"],
  ["openedByUserId", "usuario_abertura_id"],
  ["closedByUserId", "usuario_encerramento_id"],
  // regra advogado
  ["maxDiscountPercent", "desconto_maximo_percent"],
  ["maxInstallments", "parcelas_maximas"],
  ["updatedAt", "atualizado_em"],
  // minuta
  ["googleDocumentId", "id_documento_google"],
  ["isDefault", "padrao"],
  ["condominiumsJson", "condominios_json"],
  ["createdById", "criado_por_id"],
  // whatsapp
  ["batchId", "lote_id"],
  ["approvedByUserId", "aprovado_por_usuario_id"],
  ["approvedAt", "aprovado_em"],
  ["generatedAt", "gerado_em"],
  ["included", "incluido"],
  ["sentAt", "enviado_em"],
  ["responsePayload", "payload_resposta"],
  ["holderName", "nome_titular"],
  ["condominiumName", "nome_condominio"],
  ["unitLabel", "rotulo_unidade"],
  ["overdueDays", "dias_atraso"],
  ["debtReference", "referencia_debito"],
  ["templateVariables", "variaveis_template"],
  // configuracao_app - key stays? schema: chave, valor, atualizado_em
  // usuario token
  ["fcmToken", "token_fcm"],
  ["lastUsedAt", "ultimo_uso_em"],
  // proposal debt fin
  ["linkId", "vinculo_id"],
  ["fieldName", "campo"],
  ["previousValue", "valor_anterior"],
  ["newValue", "valor_novo"],
];

// Generic English field names that map to PT in Prisma (careful: only in prisma contexts)
const genericFieldMap = [
  ["name:", "nome:"],
  [" name:", " nome:"],
  ["name,", "nome,"],
  ["description:", "descricao:"],
  [" description:", " descricao:"],
  ["password:", "senha:"],
  [" password:", " senha:"],
  ["phone:", "telefone:"],
  [" phone:", " telefone:"],
  ["whatsapp:", "telefone_whatsapp:"],
  ["address:", "endereco:"],
  ["notes:", "observacao:"],
  [" notes:", " observacoes:"],
  ["active:", "ativo:"],
  [" active:", " ativo:"],
  ["avatar:", "foto_perfil:"],
  ["code:", "codigo:"],
  [" type:", " tipo:"],
  ["type:", "tipo:"],
  ["block:", "bloco:"],
  ["channel:", "canal:"],
  ["subject:", "assunto:"],
  ["amount:", "valor:"],
  ["interest:", "juros:"],
  ["fine:", "multa:"],
  ["correction:", "correcao:"],
  ["fees:", "honorarios:"],
  ["origin:", "origem:"],
  ["entity:", "entidade:"],
  ["action:", "acao:"],
  ["action ", "acao "],
  ["reason:", "motivo:"],
  ["title:", "titulo:"],
  ["event:", "evento:"],
  ["error:", "erro:"],
  ["number:", "numero:"],
  ["complement:", "complemento:"],
  ["state:", "estado:"],
  ["city:", "cidade:"],
  ["primary:", "principal:"],
  ["confirmation:", "confirmacao:"],
  ["key:", "chave:"],
  ["value:", "valor:"],
];

// where status is condominio situacao or entity status -> situacao in prisma data
// Handled manually in mappers

function walkDir(dir, files = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkDir(p, files);
    else if (ent.name.endsWith(".ts")) files.push(p);
  }
  return files;
}

function applyReplacements(content) {
  let out = content;
  for (const [from, to] of delegateMap) {
    out = out.split(from).join(to);
  }
  for (const [from, to] of prismaTypeMap) {
    out = out.split(from).join(to);
  }
  for (const [from, to] of fieldReplacements) {
    // object keys: `from:` or `from,` or `{ from }` patterns
    const patterns = [
      new RegExp(`\\b${from}:`, "g"),
      new RegExp(`\\b${from},`, "g"),
      new RegExp(`\\b${from} `, "g"),
      new RegExp(`orderBy: \\{ ${from}:`, "g"),
      new RegExp(`\\{ ${from}:`, "g"),
    ];
    for (const re of patterns) {
      out = out.replace(re, (m) => m.replace(from, to));
    }
  }
  for (const [from, to] of genericFieldMap) {
    out = out.split(from).join(to);
  }
  // includes
  out = out.replace(/include:\s*\{\s*role:\s*true/g, "include: { cargo: true");
  out = out.replace(/row\.role\b/g, "row.cargo");
  out = out.replace(/\.role\.permissionJson/g, ".cargo.permissao_json");
  // relation connects (negotiation)
  out = out.replace(/legalAssumptionBy:/g, "assuncao_juridica_por:");
  out = out.replace(/legalAssumptionReferral:/g, "assuncao_juridica_encaminhamento:");
  out = out.replace(/responsibleLawyer:/g, "advogado_responsavel:");
  // prisma check
  out = out.replace(/agreementMinutaTemplate/g, "acordo_modelo_minuta");
  // where filters audit - entity/action/userId already mapped
  // unit status field on unidade model
  out = out.replace(/(\s)status: item\.status,/g, "$1situacao_unidade: item.status,");
  out = out.replace(/status: item\.status\n/g, "situacao_unidade: item.status\n");
  // condominium status -> situacao in prisma objects only - risky with global replace
  // select externalId
  out = out.replace(/select:\s*\{\s*id:\s*true,\s*externalId:/g, "select: { id: true, identificador_externo:");
  out = out.replace(/row\.externalId/g, "row.identificador_externo");
  // row access in identity - after codemod need row.code -> row.codigo etc in TS logic
  return out;
}

const dirs = [
  path.join(root, "src/server/repositories"),
  path.join(root, "src/server/services"),
  path.join(root, "prisma/seed.ts"),
];

const files = [];
for (const d of dirs) {
  if (fs.existsSync(d) && fs.statSync(d).isFile()) files.push(d);
  else if (fs.existsSync(d)) walkDir(d, files);
}

let changed = 0;
for (const file of files) {
  const before = fs.readFileSync(file, "utf8");
  const after = applyReplacements(before);
  if (after !== before) {
    fs.writeFileSync(file, after);
    changed++;
    console.log("updated", path.relative(root, file));
  }
}
console.log(`Done: ${changed} files`);