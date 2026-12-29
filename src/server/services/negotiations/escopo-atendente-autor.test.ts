import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Cadastros, PropostaNegociacao, Unidade } from "@/data/catalogo";
import { PERMISSAO_JSON_ATENDENTE, PERMISSAO_JSON_ADVOGADO } from "@/lib/permissions/seeds";
import { parsePermissoesJson } from "@/lib/permissions/parse";
import { emptyAgreementPipelineFields } from "@/shared/lib/agreement-pipeline";
import { camposMinutaPropostaVazios } from "@/shared/lib/minuta-clicksign-campos-vazios";
import {
  atendenteAutorPropostaAtivaNaUnidade,
  unidadeIdsEscopoListagemNegociacoes,
} from "@/lib/negociacoes/escopo-atendente-autor";

const atendenteId = 2;
const permAtendente = parsePermissoesJson(PERMISSAO_JSON_ATENDENTE);
const permAdvogado = parsePermissoesJson(PERMISSAO_JSON_ADVOGADO);

function unidade(parcial: Partial<Unidade> = {}): Unidade {
  return {
    id: 10,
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
    unidadeId: 10,
    usuarioId: atendenteId,
    criadoEm: "2026-12-07T10:00:00",
    status: "Aceita",
    valorProposto: "100.00",
    valorEntrada: "0.00",
    observacoes: "",
    debitoIds: [1],
    acordoConfirmadoEm: "2026-12-07T11:00:00",
    acordoConfirmadoPorId: atendenteId,
    termosAprovados: "termos",
    advogadoResponsavelId: 5,
    valorDividaOriginal: "100.00",
    valorDividaAtualizada: "100.00",
    quantidadeParcelas: 2,
    valoresDefinidosPorId: atendenteId,
    valoresAprovadosPorId: atendenteId,
    filaNegociacaoEm: "2026-12-07T10:00:00",
    filaNegociacaoPorId: atendenteId,
    assuncaoJuridicaEm: "",
    assuncaoJuridicaPorId: null,
    encaminhamentoJuridicoAssuncaoId: "",
    ...emptyAgreementPipelineFields(),
    ...camposMinutaPropostaVazios(),
    ...parcial,
  };
}

function cadastrosBase(): Cadastros {
  return {
    unidades: [unidade()],
    propostasNegociacao: [proposta()],
    atribuicoesCobranca: [],
    usuarios: [{ id: atendenteId, nome: "RE", cargoId: 2, email: "", avatar: "", status: "Ativo" }],
    cargos: [],
    condominios: [{ id: 1, nome: "Cond", status: "Ativo", advogados: [], situacaoCobranca: "Ativa" }],
  } as unknown as Cadastros;
}

describe("escopo de listagem de negociações para atendente autor", () => {
  test("inclui unidade da proposta aceita mesmo sem carteira vigente", () => {
    const ids = unidadeIdsEscopoListagemNegociacoes(cadastrosBase(), atendenteId, permAtendente);
    assert.equal(ids.has(10), true);
  });

  test("autor com proposta Em análise conta como proposta ativa na unidade", () => {
    const base = cadastrosBase();
    base.propostasNegociacao = [proposta({ status: "Em análise" })];
    assert.equal(atendenteAutorPropostaAtivaNaUnidade(base, atendenteId, 10), true);
  });

  test("sem propostas no cadastros não expande escopo do autor (ex.: loadCadastrosForScope)", () => {
    const base = cadastrosBase();
    base.propostasNegociacao = [];
    const ids = unidadeIdsEscopoListagemNegociacoes(base, atendenteId, permAtendente);
    assert.equal(ids.has(10), false);
  });

  test("não expande escopo para advogado", () => {
    const base = cadastrosBase();
    base.usuarios.push({
      id: 5,
      nome: "Dr. Teste",
      cargoId: 3,
      email: "",
      avatar: "",
      status: "Ativo",
    });
    const ids = unidadeIdsEscopoListagemNegociacoes(base, 5, permAdvogado);
    assert.equal(ids.has(10), false);
  });
});