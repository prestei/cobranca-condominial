import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  chaveIdempotenciaDisparoWhatsapp,
  listarCandidatosDisparoWhatsapp,
} from "@/lib/integracao-whatsapp/elegibilidade";
import { montarComponentsMeta, montarVariaveisDisparo } from "@/lib/integracao-whatsapp/montar-variaveis";
import type { Cadastros } from "@/data/catalogo";

function cadastroMinimo(): Cadastros {
  return {
    cargos: [],
    usuarios: [],
    condominios: [
      {
        id: 1,
        nome: "Residencial Teste",
        status: "Ativo",
        delinquencyTrackingDays: 60,
      } as Cadastros["condominios"][number],
    ],
    unidades: [
      {
        id: 10,
        condominioId: 1,
        identificador: "101",
        status: "Ativa",
        situacao: "Em cobrança",
      } as Cadastros["unidades"][number],
    ],
    vinculos: [{ unidadeId: 10, responsavelId: 5, principal: true } as Cadastros["vinculos"][number]],
    responsaveis: [
      {
        id: 5,
        nome: "Maria Silva",
        telefone: "",
        whatsapp: "11987654321",
        email: "",
      } as Cadastros["responsaveis"][number],
    ],
    debitos: [
      {
        id: 100,
        condominioId: 1,
        unidadeId: 10,
        referencia: "10/2026",
        dataVencimento: "2025-08-01",
        status: "Vencido",
        situacaoOperacional: "Em aberto",
      } as Cadastros["debitos"][number],
    ],
    atribuicoesCobranca: [],
    atendimentos: [],
    propostasNegociacao: [],
    encaminhamentosJuridicos: [],
    documentosJuridicos: [],
    parcelasAcordo: [],
    pagamentosAcordo: [],
    importacoes: [],
    auditoria: [],
    notificacoesInternas: [],
    notificacaoFalhas: [],
  };
}

describe("integracao-whatsapp elegibilidade", () => {
  it("lista candidato quando prazo do condomínio foi atingido", () => {
    const candidatos = listarCandidatosDisparoWhatsapp(cadastroMinimo(), "2025-12-01");
    assert.equal(candidatos.length, 1);
    assert.equal(candidatos[0].unidadeId, 10);
    assert.equal(candidatos[0].telefone, "11987654321");
    assert.ok(candidatos[0].elapsedDays >= 60);
  });

  it("monta chave de idempotência estável", () => {
    const chave = chaveIdempotenciaDisparoWhatsapp(10, 100, 60);
    assert.equal(chave, "whatsapp_disparo:10:100:60:prazo");
  });
});

describe("integracao-whatsapp montar variaveis", () => {
  it("monta components Meta na ordem configurada", () => {
    const vars = montarVariaveisDisparo({
      nomeTitular: "Maria Silva",
      nomeCondominio: "Residencial Teste",
      rotuloUnidade: "101",
    });
    assert.equal(vars.nome, "Maria");
    const components = montarComponentsMeta(["nome", "condominio", "unidade"], vars);
    assert.equal(components.length, 1);
    const body = components[0] as { parameters: Array<{ text: string }> };
    assert.deepEqual(body.parameters.map((p) => p.text), ["Maria", "Residencial Teste", "101"]);
  });
});