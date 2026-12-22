import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { PropostaNegociacao } from "@/data/catalogo";
import {
  applyAgreementPipelineCompletion,
  emptyAgreementPipelineFields,
  pendingAgreementPipelineStep,
  agreementPipelineProgress,
} from "@/shared/lib/agreement-pipeline";
import { camposMinutaPropostaVazios } from "@/shared/lib/minuta-clicksign-campos-vazios";

function proposta(parcial: Partial<PropostaNegociacao> = {}): PropostaNegociacao {
  return {
    id: 1,
    condominioId: 1,
    unidadeId: 1,
    usuarioId: 2,
    criadoEm: "2026-12-01T10:00:00",
    status: "Em análise",
    valorProposto: "1000.00",
    valorEntrada: "0.00",
    observacoes: "",
    debitoIds: [1],
    acordoConfirmadoEm: "",
    acordoConfirmadoPorId: null,
    termosAprovados: "",
    advogadoResponsavelId: 5,
    valorDividaOriginal: "1200.00",
    valorDividaAtualizada: "1200.00",
    quantidadeParcelas: 3,
    valoresDefinidosPorId: 2,
    valoresAprovadosPorId: null,
    filaNegociacaoEm: "2026-12-01T10:00:00",
    filaNegociacaoPorId: 2,
    assuncaoJuridicaEm: "",
    assuncaoJuridicaPorId: null,
    encaminhamentoJuridicoAssuncaoId: "",
    ...emptyAgreementPipelineFields(),
    ...camposMinutaPropostaVazios(),
    ...parcial,
  };
}

describe("pipeline do acordo", () => {
  test("proposta em análise pede atendimento e acordo", () => {
    assert.equal(pendingAgreementPipelineStep(proposta()), "agreement");
  });

  test("acordo aceito pede envio dos documentos", () => {
    const item = proposta({
      status: "Aceita",
      acordoConfirmadoEm: "2026-12-02T12:00:00",
      acordoConfirmadoPorId: 1,
    });
    assert.equal(pendingAgreementPipelineStep(item), "documents_sent");
  });

  test("recusada não gera etapa pendente", () => {
    assert.equal(pendingAgreementPipelineStep(proposta({ status: "Recusada" })), null);
  });

  test("etapas manuais avançam na ordem", () => {
    let item = proposta({
      status: "Aceita",
      acordoConfirmadoEm: "2026-12-02T12:00:00",
      acordoConfirmadoPorId: 1,
    });
    item = applyAgreementPipelineCompletion(item, "documents_sent", "2026-12-03T09:00:00", 2);
    assert.equal(pendingAgreementPipelineStep(item), "confirmation");
    item = applyAgreementPipelineCompletion(item, "confirmation", "2026-12-04T09:00:00", 2);
    assert.equal(pendingAgreementPipelineStep(item), "condo_boletos");
    item = applyAgreementPipelineCompletion(item, "condo_boletos", "2026-12-05T09:00:00", 2);
    assert.equal(pendingAgreementPipelineStep(item), "forwarding");
    item = applyAgreementPipelineCompletion(item, "forwarding", "2026-12-06T09:00:00", 2);
    assert.equal(pendingAgreementPipelineStep(item), "homologation");
    item = applyAgreementPipelineCompletion(item, "homologation", "2026-12-07T09:00:00", 2);
    const progresso = agreementPipelineProgress(item);
    assert.equal(progresso.pendingStep, null);
    assert.equal(progresso.done, true);
  });
});