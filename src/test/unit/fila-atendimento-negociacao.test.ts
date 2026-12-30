import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Cadastros, PropostaNegociacao, Unidade } from "@/data/catalogo";
import { emptyAgreementPipelineFields } from "@/shared/lib/agreement-pipeline";
import { camposMinutaPropostaVazios } from "@/shared/lib/minuta-clicksign-campos-vazios";
import { unidadeElegivelFilaAtendimento } from "@/shared/lib/fila-helpers";
import { unidadeEmNegociacaoOperacionalFromUnidade } from "@/lib/debitos/settlement-rules";
import { situacaoOperacionalFila } from "@/shared/lib/fila-helpers";

function unidade(parcial: Partial<Unidade> = {}): Unidade {
  return {
    id: 1,
    condominioId: 1,
    identificacao: "MB-0102",
    bloco: "MB",
    tipo: "Apartamento",
    status: "Ativa",
    situacao: "Em cobrança",
    ...parcial,
  };
}

function proposta(parcial: Partial<PropostaNegociacao> = {}): PropostaNegociacao {
  return {
    id: 1,
    condominioId: 1,
    unidadeId: 1,
    usuarioId: 2,
    criadoEm: "2026-12-07T10:00:00",
    status: "Em análise",
    valorProposto: "4025.31",
    valorEntrada: "0.00",
    observacoes: "",
    debitoIds: [1],
    acordoConfirmadoEm: "",
    acordoConfirmadoPorId: null,
    termosAprovados: "",
    advogadoResponsavelId: 5,
    valorDividaOriginal: "2689.61",
    valorDividaAtualizada: "4025.31",
    quantidadeParcelas: null,
    valoresDefinidosPorId: 2,
    valoresAprovadosPorId: null,
    filaNegociacaoEm: "2026-12-07T10:00:00",
    filaNegociacaoPorId: 2,
    assuncaoJuridicaEm: "",
    assuncaoJuridicaPorId: null,
    encaminhamentoJuridicoAssuncaoId: "",
    ...emptyAgreementPipelineFields(),
    ...camposMinutaPropostaVazios(),
    ...parcial,
  };
}

function cadastros(propostas: PropostaNegociacao[]): Cadastros {
  return { propostasNegociacao: propostas, debitos: [] } as Cadastros;
}

describe("fila de atendimento com proposta em análise", () => {
  test("proposta em análise continua na fila de atendimentos mesmo visível em negociações", () => {
    const item = unidade();
    const base = cadastros([proposta()]);
    assert.equal(unidadeEmNegociacaoOperacionalFromUnidade(base, item), false);
    assert.equal(unidadeElegivelFilaAtendimento(item, base), true);
  });

  test("débito já marcado Em negociação com proposta em análise continua na fila", () => {
    const item = unidade();
    const base = {
      propostasNegociacao: [proposta()],
      debitos: [
        {
          id: 1,
          unidadeId: 1,
          status: "Vencido",
          situacaoOperacional: "Em negociação",
        },
      ],
    } as Cadastros;
    assert.equal(unidadeEmNegociacaoOperacionalFromUnidade(base, item), false);
    assert.equal(unidadeElegivelFilaAtendimento(item, base), true);
  });

  test("proposta em análise reflete situação Em negociação na fila (sem confundir com status da proposta)", () => {
    const item = unidade();
    const base = cadastros([proposta()]);
    assert.equal(situacaoOperacionalFila(base, item, true), "Em negociação");
    assert.equal(situacaoOperacionalFila(base, item, false), "Em negociação");
  });

  test("inadimplente com «Sem cobrança» cadastral (pós-importação) entra na fila", () => {
    const item = unidade({ situacao: "Sem cobrança" });
    const base = {
      propostasNegociacao: [],
      debitos: [
        {
          id: 1,
          unidadeId: 1,
          status: "Vencido",
          dataVencimento: "2025-08-01",
          dataPagamento: "",
          situacaoOperacional: "Em aberto",
        },
      ],
    } as Cadastros;
    assert.equal(unidadeElegivelFilaAtendimento(item, base), true);
  });

  test("acordo aceito tira a unidade da fila de atendimentos", () => {
    const item = unidade();
    const base = cadastros([
      proposta({
        status: "Aceita",
        acordoConfirmadoEm: "2026-12-07T11:00:00",
        acordoConfirmadoPorId: 2,
      }),
    ]);
    assert.equal(unidadeEmNegociacaoOperacionalFromUnidade(base, item), true);
    assert.equal(unidadeElegivelFilaAtendimento(item, base), false);
  });

  test("inadimplente na carteira com proposta aceita não volta para a fila", () => {
    const item = unidade({ situacao: "Em cobrança" });
    const base = {
      propostasNegociacao: [
        proposta({
          status: "Aceita",
          acordoConfirmadoEm: "2026-12-30T11:36:00",
          acordoConfirmadoPorId: 2,
        }),
      ],
      debitos: [
        {
          id: 1,
          unidadeId: 1,
          status: "Vencido",
          dataVencimento: "2025-08-01",
          dataPagamento: "",
          situacaoOperacional: "Em negociação",
        },
      ],
    } as Cadastros;
    assert.equal(unidadeElegivelFilaAtendimento(item, base), false);
  });
});