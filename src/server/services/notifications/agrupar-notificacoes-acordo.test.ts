import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { NotificacaoInterna, PropostaNegociacao } from "@/data/catalogo";
import { emptyAgreementPipelineFields } from "@/shared/lib/agreement-pipeline";
import { agruparNotificacoesEtapasAcordo } from "@/lib/notificacoes/agrupar-notificacoes-acordo";

const propostaId = "prop-1";

function notificacao(parcial: Partial<NotificacaoInterna>): NotificacaoInterna {
  return {
    id: 1,
    chaveIdempotencia: "k1",
    evento: "acordo_etapa_pendente",
    destinatarioId: 2,
    titulo: "Etapa pendente: Envio dos documentos",
    descricao: "ALAMEDA · 001 · texto",
    entidadeTipo: "negotiation_proposal",
    registroId: propostaId,
    unidadeId: 10,
    condominioId: 1,
    criadoEm: "2026-12-07T12:00:00.000Z",
    lidaEm: null,
    ...parcial,
  };
}

function proposta(parcial: Partial<PropostaNegociacao> = {}): PropostaNegociacao {
  return {
    id: propostaId,
    condominioId: 1,
    unidadeId: 10,
    usuarioId: 2,
    criadoEm: "2026-12-07T10:00:00",
    status: "Aceita",
    valorProposto: "100.00",
    valorEntrada: "0.00",
    observacoes: "",
    debitoIds: [1],
    acordoConfirmadoEm: "2026-12-07T11:00:00",
    acordoConfirmadoPorId: 2,
    termosAprovados: "ok",
    minutaHtml: "",
    advogadoResponsavelId: 5,
    valorDividaOriginal: "100.00",
    valorDividaAtualizada: "100.00",
    quantidadeParcelas: 2,
    valoresDefinidosPorId: 2,
    valoresAprovadosPorId: 2,
    filaNegociacaoEm: "2026-12-07T10:00:00",
    filaNegociacaoPorId: 2,
    assuncaoJuridicaEm: "",
    assuncaoJuridicaPorId: null,
    encaminhamentoJuridicoAssuncaoId: "",
    ...emptyAgreementPipelineFields(),
    ...parcial,
  } as PropostaNegociacao;
}

describe("agruparNotificacoesEtapasAcordo", () => {
  test("funde lembrete e aviso imediato da mesma etapa", () => {
    const lista = [
      notificacao({ id: 1, evento: "acordo_etapa_pendente", criadoEm: "2026-12-07T12:00:00.000Z" }),
      notificacao({
        id: 2,
        evento: "acordo_etapa_lembrete",
        titulo: "Ainda pendente: Envio dos documentos",
        criadoEm: "2026-12-07T12:01:00.000Z",
      }),
    ];
    const resultado = agruparNotificacoesEtapasAcordo(lista, [proposta()]);
    assert.equal(resultado.length, 1);
    assert.equal(resultado[0]?.titulo, "Etapa pendente: Envio dos documentos");
    assert.equal(resultado[0]?.id, 2);
  });

  test("oculta etapas antigas quando a proposta avançou no pipeline", () => {
    const lista = [
      notificacao({
        id: 1,
        titulo: "Etapa pendente: Atendimento e acordo",
        criadoEm: "2026-12-07T11:50:00.000Z",
      }),
      notificacao({
        id: 2,
        titulo: "Ainda pendente: Envio dos documentos",
        criadoEm: "2026-12-07T12:00:00.000Z",
      }),
    ];
    const resultado = agruparNotificacoesEtapasAcordo(lista, [proposta()]);
    assert.equal(resultado.length, 1);
    assert.equal(resultado[0]?.titulo, "Etapa pendente: Envio dos documentos");
  });
});