import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Cadastros, PropostaNegociacao, Unidade } from "@/data/catalogo";
import { emptyAgreementPipelineFields } from "@/shared/lib/agreement-pipeline";
import { camposMinutaPropostaVazios } from "@/shared/lib/minuta-clicksign-campos-vazios";
import { faseOperacionalUnidadeListagem } from "@/shared/lib/fase-operacional-unidade-listagem";

function unidade(parcial: Partial<Unidade> = {}): Unidade {
  return {
    id: 1,
    condominioId: 1,
    identificacao: "0502",
    bloco: "",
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
    criadoEm: "2026-12-30T10:00:00",
    status: "Aceita",
    valorProposto: "100",
    valorEntrada: "0",
    observacoes: "",
    debitoIds: [1],
    acordoConfirmadoEm: "2026-12-30T11:36:00",
    acordoConfirmadoPorId: 2,
    termosAprovados: "",
    advogadoResponsavelId: null,
    valorDividaOriginal: "100",
    valorDividaAtualizada: "100",
    quantidadeParcelas: 2,
    valoresDefinidosPorId: 2,
    valoresAprovadosPorId: 2,
    filaNegociacaoEm: "",
    filaNegociacaoPorId: null,
    assuncaoJuridicaEm: "",
    assuncaoJuridicaPorId: null,
    encaminhamentoJuridicoAssuncaoId: "",
    ...emptyAgreementPipelineFields(),
    ...camposMinutaPropostaVazios(),
    ...parcial,
  };
}

describe("fase operacional na listagem de unidades", () => {
  test("proposta aceita → Em negociação", () => {
    const item = unidade();
    const cadastros = {
      propostasNegociacao: [proposta()],
      debitos: [],
      atribuicoesCobranca: [{ unidadeId: 1, atendenteId: 2, encerradoEm: "" }],
      atendimentos: [],
    } as Cadastros;
    const fase = faseOperacionalUnidadeListagem(cadastros, item, { temDebitoOperacionalAberto: true });
    assert.equal(fase?.rotulo, "Em negociação");
  });

  test("inadimplente sem negociador → Aguardando atendimento", () => {
    const item = unidade({ situacao: "Sem cobrança" });
    const cadastros = {
      propostasNegociacao: [],
      debitos: [],
      atribuicoesCobranca: [],
      atendimentos: [],
    } as Cadastros;
    const fase = faseOperacionalUnidadeListagem(cadastros, item, { temDebitoOperacionalAberto: true });
    assert.equal(fase?.rotulo, "Aguardando atendimento");
  });

  test("sem débito e sem cobrança ativa → sem fase", () => {
    const item = unidade({ situacao: "Sem cobrança" });
    const cadastros = {
      propostasNegociacao: [],
      debitos: [],
      atribuicoesCobranca: [],
      atendimentos: [],
    } as Cadastros;
    const fase = faseOperacionalUnidadeListagem(cadastros, item, { temDebitoOperacionalAberto: false });
    assert.equal(fase, null);
  });
});