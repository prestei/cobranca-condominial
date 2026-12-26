-- Índices para consultas de atendimentos por unidade e ordenação por data.
CREATE INDEX IF NOT EXISTS "service_ticket_unidade_id_idx" ON "atendimento"("unidade_id");
CREATE INDEX IF NOT EXISTS "service_ticket_data_hora_idx" ON "atendimento"("data_hora" DESC);