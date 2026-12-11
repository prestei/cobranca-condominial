-- Idempotente: só renomeia se o dump/legado ainda tiver tabelas em inglês.

DO $rename$
BEGIN
  IF to_regclass('public.app_setting') IS NOT NULL THEN
    ALTER TABLE "app_setting" RENAME TO "configuracao_app";
  END IF;
  IF to_regclass('public.role') IS NOT NULL THEN
    ALTER TABLE "role" RENAME TO "cargo";
  END IF;
  IF to_regclass('public.user') IS NOT NULL THEN
    ALTER TABLE "user" RENAME TO "usuario";
  END IF;
  IF to_regclass('public.condominium') IS NOT NULL THEN
    ALTER TABLE "condominium" RENAME TO "condominio";
  END IF;
  IF to_regclass('public.unit') IS NOT NULL THEN
    ALTER TABLE "unit" RENAME TO "unidade";
  END IF;
  IF to_regclass('public.responsible_party') IS NOT NULL THEN
    ALTER TABLE "responsible_party" RENAME TO "responsavel";
  END IF;
  IF to_regclass('public.unit_responsible_party') IS NOT NULL THEN
    ALTER TABLE "unit_responsible_party" RENAME TO "unidade_responsavel";
  END IF;
  IF to_regclass('public.debt') IS NOT NULL THEN
    ALTER TABLE "debt" RENAME TO "debito";
  END IF;
  IF to_regclass('public.debt_settlement') IS NOT NULL THEN
    ALTER TABLE "debt_settlement" RENAME TO "quitacao_debito";
  END IF;
  IF to_regclass('public.debt_operational_situation_change') IS NOT NULL THEN
    ALTER TABLE "debt_operational_situation_change" RENAME TO "debito_hist_situacao";
  END IF;
  IF to_regclass('public.unit_delinquency_period') IS NOT NULL THEN
    ALTER TABLE "unit_delinquency_period" RENAME TO "unidade_periodo_inadimplencia";
  END IF;
  IF to_regclass('public.import') IS NOT NULL THEN
    ALTER TABLE "import" RENAME TO "importacao";
  END IF;
  IF to_regclass('public.audit_log') IS NOT NULL THEN
    ALTER TABLE "audit_log" RENAME TO "log_auditoria";
  END IF;
  IF to_regclass('public.collection_assignment') IS NOT NULL THEN
    ALTER TABLE "collection_assignment" RENAME TO "atribuicao_cobranca";
  END IF;
  IF to_regclass('public.service_ticket') IS NOT NULL THEN
    ALTER TABLE "service_ticket" RENAME TO "atendimento";
  END IF;
  IF to_regclass('public.lawyer_negotiation_rule') IS NOT NULL THEN
    ALTER TABLE "lawyer_negotiation_rule" RENAME TO "regra_negociacao_advogado";
  END IF;
  IF to_regclass('public.negotiation_proposal') IS NOT NULL THEN
    ALTER TABLE "negotiation_proposal" RENAME TO "proposta_negociacao";
  END IF;
  IF to_regclass('public.negotiation_next_step_decision') IS NOT NULL THEN
    ALTER TABLE "negotiation_next_step_decision" RENAME TO "negociacao_proximo_passo";
  END IF;
  IF to_regclass('public.negotiation_proposal_debt') IS NOT NULL THEN
    ALTER TABLE "negotiation_proposal_debt" RENAME TO "proposta_negociacao_debito";
  END IF;
  IF to_regclass('public.negotiation_proposal_debt_financial_change') IS NOT NULL THEN
    ALTER TABLE "negotiation_proposal_debt_financial_change" RENAME TO "proposta_debito_hist_fin";
  END IF;
  IF to_regclass('public.agreement_installment') IS NOT NULL THEN
    ALTER TABLE "agreement_installment" RENAME TO "acordo_parcela";
  END IF;
  IF to_regclass('public.agreement_payment') IS NOT NULL THEN
    ALTER TABLE "agreement_payment" RENAME TO "acordo_pagamento";
  END IF;
  IF to_regclass('public.legal_case_referral') IS NOT NULL THEN
    ALTER TABLE "legal_case_referral" RENAME TO "encaminhamento_juridico";
  END IF;
  IF to_regclass('public.legal_document') IS NOT NULL THEN
    ALTER TABLE "legal_document" RENAME TO "documento_juridico";
  END IF;
  IF to_regclass('public.internal_notification') IS NOT NULL THEN
    ALTER TABLE "internal_notification" RENAME TO "notificacao_interna";
  END IF;
  IF to_regclass('public.notification_failure') IS NOT NULL THEN
    ALTER TABLE "notification_failure" RENAME TO "falha_notificacao";
  END IF;
  IF to_regclass('public.user_push_token') IS NOT NULL THEN
    ALTER TABLE "user_push_token" RENAME TO "usuario_token_push";
  END IF;
  IF to_regclass('public.agreement_minuta_template') IS NOT NULL THEN
    ALTER TABLE "agreement_minuta_template" RENAME TO "acordo_modelo_minuta";
  END IF;
END
$rename$;
