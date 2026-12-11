-- Colunas ainda em inglês → português (idempotente).
-- Só age se a tabela PT existir (após 20261211160000).

CREATE OR REPLACE FUNCTION pg_tmp_rename_col(t regclass, old text, neu text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_attribute a
    WHERE a.attrelid = t AND a.attname = old AND NOT a.attisdropped
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_attribute a
    WHERE a.attrelid = t AND a.attname = neu AND NOT a.attisdropped
  ) THEN
    EXECUTE format('ALTER TABLE %s RENAME COLUMN %I TO %I', t, old, neu);
  END IF;
END;
$$;

DO $cols$
BEGIN
  IF to_regclass('public.condominio') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('condominio'::regclass, 'status', 'situacao');
    PERFORM pg_tmp_rename_col('condominio'::regclass, 'delinquency_tracking_days', 'dias_rastreamento_inadimplencia');
    PERFORM pg_tmp_rename_col('condominio'::regclass, 'issued_amounts_json', 'valores_emitidos_json');
  END IF;

  IF to_regclass('public.unidade') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('unidade'::regclass, 'status', 'situacao_unidade');
  END IF;

  IF to_regclass('public.debito') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('debito'::regclass, 'status', 'situacao');
  END IF;

  IF to_regclass('public.quitacao_debito') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('quitacao_debito'::regclass, 'debt_id', 'debito_id');
    PERFORM pg_tmp_rename_col('quitacao_debito'::regclass, 'unit_id', 'unidade_id');
    PERFORM pg_tmp_rename_col('quitacao_debito'::regclass, 'settled_at', 'quitado_em');
    PERFORM pg_tmp_rename_col('quitacao_debito'::regclass, 'paid_amount', 'valor_pago');
    PERFORM pg_tmp_rename_col('quitacao_debito'::regclass, 'proposal_id', 'proposta_id');
    PERFORM pg_tmp_rename_col('quitacao_debito'::regclass, 'confirmed_by_user_id', 'confirmado_por_usuario_id');
    PERFORM pg_tmp_rename_col('quitacao_debito'::regclass, 'unit_situation_before', 'situacao_unidade_antes');
    PERFORM pg_tmp_rename_col('quitacao_debito'::regclass, 'unit_situation_after', 'situacao_unidade_depois');
    PERFORM pg_tmp_rename_col('quitacao_debito'::regclass, 'source', 'origem');
    PERFORM pg_tmp_rename_col('quitacao_debito'::regclass, 'notes', 'observacoes');
  END IF;

  IF to_regclass('public.importacao') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('importacao'::regclass, 'status', 'situacao');
  END IF;
  IF to_regclass('public.atendimento') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('atendimento'::regclass, 'status', 'situacao');
  END IF;
  IF to_regclass('public.encaminhamento_juridico') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('encaminhamento_juridico'::regclass, 'status', 'situacao');
  END IF;
  IF to_regclass('public.whatsapp_disparo_lote') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('whatsapp_disparo_lote'::regclass, 'status', 'situacao');
  END IF;
  IF to_regclass('public.whatsapp_disparo_item') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('whatsapp_disparo_item'::regclass, 'status', 'situacao');
  END IF;

  IF to_regclass('public.proposta_negociacao') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'status', 'situacao');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'negotiation_queue_at', 'fila_negociacao_em');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'negotiation_queue_by_user_id', 'fila_negociacao_por_usuario_id');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'legal_assumption_at', 'assuncao_juridica_em');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'legal_assumption_by_user_id', 'assuncao_juridica_por_usuario_id');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'legal_assumption_referral_id', 'assuncao_juridica_encaminhamento_id');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'documents_sent_at', 'documentos_enviados_em');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'documents_sent_by_id', 'documentos_enviados_por_id');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'confirmation_at', 'confirmacao_em');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'confirmation_by_id', 'confirmacao_por_id');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'condo_boletos_sent_at', 'boletos_condominio_enviados_em');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'condo_boletos_sent_by_id', 'boletos_condominio_enviados_por_id');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'forwarded_at', 'encaminhado_em');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'forwarded_by_id', 'encaminhado_por_id');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'homologated_at', 'homologado_em');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'homologated_by_id', 'homologado_por_id');
    PERFORM pg_tmp_rename_col('proposta_negociacao'::regclass, 'minuta_google_document_id', 'minuta_id_documento_google');
  END IF;

  IF to_regclass('public.negociacao_proximo_passo') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('negociacao_proximo_passo'::regclass, 'proposal_id', 'proposta_id');
    PERFORM pg_tmp_rename_col('negociacao_proximo_passo'::regclass, 'decided_at', 'decidido_em');
    PERFORM pg_tmp_rename_col('negociacao_proximo_passo'::regclass, 'action', 'acao');
    PERFORM pg_tmp_rename_col('negociacao_proximo_passo'::regclass, 'analysis_target', 'alvo_analise');
    PERFORM pg_tmp_rename_col('negociacao_proximo_passo'::regclass, 'destination_label', 'rotulo_destino');
    PERFORM pg_tmp_rename_col('negociacao_proximo_passo'::regclass, 'responsible_user_id', 'usuario_responsavel_id');
    PERFORM pg_tmp_rename_col('negociacao_proximo_passo'::regclass, 'legal_referral_id', 'encaminhamento_juridico_id');
    PERFORM pg_tmp_rename_col('negociacao_proximo_passo'::regclass, 'notes', 'observacoes');
    PERFORM pg_tmp_rename_col('negociacao_proximo_passo'::regclass, 'idempotency_key', 'chave_idempotencia');
  END IF;

  IF to_regclass('public.acordo_modelo_minuta') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('acordo_modelo_minuta'::regclass, 'google_document_id', 'id_documento_google');
  END IF;
  IF to_regclass('public.log_auditoria') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('log_auditoria'::regclass, 'user_agent', 'agente_usuario');
  END IF;
  IF to_regclass('public.usuario_token_push') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('usuario_token_push'::regclass, 'user_agent', 'agente_usuario');
    PERFORM pg_tmp_rename_col('usuario_token_push'::regclass, 'fcm_token', 'token_fcm');
  END IF;
  IF to_regclass('public.usuario') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('usuario'::regclass, 'avatar', 'foto_perfil');
  END IF;
  IF to_regclass('public.responsavel') IS NOT NULL THEN
    PERFORM pg_tmp_rename_col('responsavel'::regclass, 'whatsapp', 'telefone_whatsapp');
  END IF;
END
$cols$;

DROP FUNCTION pg_tmp_rename_col(regclass, text, text);
