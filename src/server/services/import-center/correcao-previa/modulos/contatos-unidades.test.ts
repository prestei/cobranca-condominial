import assert from "node:assert/strict";
import test from "node:test";
import { aplicarCorrecoesPayloadContatosUnidades } from "@/lib/importacao-centro/correcao-previa/modulos/contatos-unidades";
import type { ResponsavelVinculoImportPayload } from "@/shared/types/spreadsheet-import";

const contexto = {
  condominios: [{ id: 17, nome: "Condomínio Residencial Floratta" }],
  unidades: [
    { id: 1001, condominioId: 17, identificacao: "01", bloco: "001" },
    { id: 1002, condominioId: 17, identificacao: "02", bloco: "001" },
  ],
};

const payloadBase: ResponsavelVinculoImportPayload = {
  unidadeId: 1001,
  tipoVinculo: "Proprietario",
  tipoRelatorio: "Proprietário",
  principal: true,
  responsavel: {
    nome: "João da Silva",
    cpfCnpj: "52998224725",
    tipoPessoa: "Fisica",
    telefone: "75999887766",
    email: "joao@email.com",
    endereco: "",
    observacoes: "",
  },
};

test("contatos correção — atualiza telefone e e-mail mantendo unidade", () => {
  const resultado = aplicarCorrecoesPayloadContatosUnidades(
    payloadBase,
    undefined,
    { telefone: "(75) 99999-0000", email: "novo@email.com" },
    contexto,
  );
  assert.equal(resultado.erros.length, 0);
  assert.equal(resultado.aplicadas.length, 2);
  assert.ok(resultado.payload);
  assert.equal(resultado.payload.unidadeId, 1001);
  assert.equal(resultado.payload.responsavel.telefone, "75999990000");
  assert.equal(resultado.payload.responsavel.email, "novo@email.com");
});

test("contatos correção — reconcilia unidade a partir de dados originais sem payload", () => {
  const resultado = aplicarCorrecoesPayloadContatosUnidades(
    undefined,
    {
      condominio: "Floratta",
      unidade: "999 99",
      nome: "Maria Souza",
      telefone: "75988776655",
      tipo: "Inquilino",
      "cpf/cnpj": "IMPORT-CONT-teste",
    },
    { identificacao: "001 02" },
    contexto,
  );
  assert.equal(resultado.erros.length, 0, resultado.erroParse ?? resultado.erros.join("; "));
  assert.ok(resultado.payload, resultado.erroParse ?? "sem payload");
  assert.equal(resultado.payload.unidadeId, 1002);
  assert.match(resultado.payload.responsavel.nome, /maria/i);
});

test("contatos correção — rejeita campo não suportado", () => {
  const resultado = aplicarCorrecoesPayloadContatosUnidades(
    payloadBase,
    undefined,
    { campoInvalido: "x" },
    contexto,
  );
  assert.ok(resultado.erros.some((msg) => /não pode ser corrigido/i.test(msg)));
});
