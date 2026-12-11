import fs from "fs";
import path from "path";

const root = path.resolve(import.meta.dirname, "..");

const replacements = [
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
  ['"agreementMinutaTemplate"', '"acordo_modelo_minuta"'],
];

function walkDir(dir, files = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkDir(p, files);
    else if (ent.name.endsWith(".ts")) files.push(p);
  }
  return files;
}

const targets = [
  ...walkDir(path.join(root, "src/server/repositories")),
  ...walkDir(path.join(root, "src/server/services")),
  path.join(root, "prisma/seed.ts"),
];

let changed = 0;
for (const file of targets) {
  if (!fs.existsSync(file)) continue;
  let out = fs.readFileSync(file, "utf8");
  const before = out;
  for (const [from, to] of replacements) out = out.split(from).join(to);
  if (out !== before) {
    fs.writeFileSync(file, out);
    changed++;
  }
}
console.log(`Delegates updated in ${changed} files`);