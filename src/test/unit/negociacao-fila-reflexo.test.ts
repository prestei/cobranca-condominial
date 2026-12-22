import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Atendimento, Cadastros, PropostaNegociacao, Unidade } from "@/data/catalogo";
import { emptyAgreementPipelineFields } from "@/shared/lib/agreement-pipeline";
import { camposMinutaPropostaVazios } from "@/shared/lib/minuta-clicksign-campos-vazios";
import { formatarDataHoraUltimoAtendimentoFila } from "@/shared/lib/fila-helpers";
import {
  consolidarUltimoAtendimentoUnidade,
  resumoNegociacaoFilaUnidade,
  situacaoOperacionalFilaComNegociacao,
} from "@/shared/lib/negociacao-fila-reflexo";

function unidade(parcial: Partial<Unidade> = {}): Unidade {
  return {
    id: 1,
    condominioId: 1,
    identificacao: "001",
    bloco: "",
    tipo: "Apartamento",
    status: "Ativa",
    situacao: "Em cobrança",
    ...parcial,
  };
}

function proposta(parcial: Partial<PropostaNegociacao> = {}): PropostaNegociacao {
  return {
    id: "p-test",
    condominioId: 1,
    unidadeId: 1,
    usuarioId: 2,
    criadoEm: "2026-12-10T14:30:00",
    status: "Em análise",
    valorProposto: "521.30",
    valorEntrada: "0.00",
    observacoes: "",
    debitoIds: [1],
    acordoConfirmadoEm: "",
    acordoConfirmadoPorId: null,
    termosAprovados: "",
    advogadoResponsavelId: 5,
    valorDividaOriginal: "521.30",
    valorDividaAtualizada: "521.30",
    quantidadeParcelas: null,
    valoresDefinidosPorId: 2,
    valoresAprovadosPorId: null,
    filaNegociacaoEm: "2026-12-10T14:30:00",
    filaNegociacaoPorId: 2,
    assuncaoJuridicaEm: "",
    assuncaoJuridicaPorId: null,
    encaminhamentoJuridicoAssuncaoId: "",
    ...emptyAgreementPipelineFields(),
    ...camposMinutaPropostaVazios(),
    ...parcial,
  };
}

function baseCadastros(extra: Partial<Cadastros> = {}): Cadastros {
  return {
    propostasNegociacao: [proposta()],
    atendimentos: [] as Atendimento[],
    debitos: [],
    ...extra,
  } as Cadastros;
}

describe("reflexo negociação na fila de atendimentos", () => {
  test("formatar último atendimento na fila com data e horário", () => {
    assert.equal(formatarDataHoraUltimoAtendimentoFila("2026-12-10T14:30:00"), "10/12/2026 · 14:30");
    assert.equal(formatarDataHoraUltimoAtendimentoFila("2026-12-10"), "10/12/2026");
  });

  test("último atendimento consolidado usa data da proposta quando não há palitagem", () => {
    const cadastros = baseCadastros();
    const ultimo = consolidarUltimoAtendimentoUnidade(cadastros, 1, null);
    assert.equal(ultimo, "2026-12-10T14:30:00");
  });

  test("resumo da negociação para indicador visual", () => {
    const resumo = resumoNegociacaoFilaUnidade(baseCadastros(), 1);
    assert.ok(resumo);
    assert.equal(resumo.statusProposta, "Em análise");
    assert.equal(resumo.indicador, "Proposta em análise");
    assert.equal(resumo.valorProposto, "521.30");
  });

  test("palitagem sem RE atribuído reflete Em cobrança (não Novo)", () => {
    const ticket: Atendimento = {
      id: "t1",
      unidadeId: "1",
      responsavelId: "",
      usuarioId: 2,
      dataHora: "2026-12-10T00:25:00",
      canal: "Telefone",
      respondeu: "Não",
      motivo: "",
      assunto: "Contato",
      descricao: "",
      status: "Pendente",
      dataProximaAcao: "2026-12-11T00:25:00",
      proximaAcao: "Retornar",
      retornoConcluidoEm: "",
      retornoConcluidoPorId: null,
    };
    const cadastros = baseCadastros({ propostasNegociacao: [], atendimentos: [ticket] });
    assert.equal(situacaoOperacionalFilaComNegociacao(cadastros, unidade(), false), "Em cobrança");
  });

  test("proposta recusada com histórico vira Revisar situação (não Novo)", () => {
    const ticket: Atendimento = {
      id: "t1",
      unidadeId: "1",
      responsavelId: "",
      usuarioId: 2,
      dataHora: "2026-12-09T10:00:00",
      canal: "Telefone",
      respondeu: "Não",
      motivo: "",
      assunto: "Contato",
      descricao: "",
      status: "Pendente",
      dataProximaAcao: "",
      proximaAcao: "",
      retornoConcluidoEm: "",
      retornoConcluidoPorId: null,
    };
    const cadastros = baseCadastros({
      propostasNegociacao: [proposta({ status: "Recusada" })],
      atendimentos: [ticket],
    });
    assert.equal(situacaoOperacionalFilaComNegociacao(cadastros, unidade(), true), "Revisar situação");
  });
});