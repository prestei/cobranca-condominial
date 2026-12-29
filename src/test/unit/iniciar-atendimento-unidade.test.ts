import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { SITUACAO_COBRANCA_PADRAO, type Cadastros, type Unidade } from "@/data/catalogo";
import { unidadePodeIniciarAtendimento } from "@/shared/lib/iniciar-atendimento-unidade";

const baseCadastros = (): Pick<Cadastros, "propostasNegociacao" | "debitos"> => ({
  propostasNegociacao: [],
  debitos: [],
});

describe("unidadePodeIniciarAtendimento", () => {
  test("Em cobrança ativa pode iniciar", () => {
    const unidade: Pick<Unidade, "id" | "status" | "situacao"> = {
      id: 10,
      status: "Ativa",
      situacao: "Em cobrança",
    };
    assert.equal(unidadePodeIniciarAtendimento(unidade, baseCadastros()), true);
  });

  test("Sem cobrança com débito operacional em aberto pode iniciar", () => {
    const unidade: Pick<Unidade, "id" | "status" | "situacao"> = {
      id: 10,
      status: "Ativa",
      situacao: SITUACAO_COBRANCA_PADRAO,
    };
    const cadastros = {
      ...baseCadastros(),
      debitos: [
        {
          id: 1,
          unidadeId: 10,
          condominioId: 1,
          status: "Vencido",
          situacaoInadimplencia: "Ativa",
        } as Cadastros["debitos"][number],
      ],
    };
    assert.equal(unidadePodeIniciarAtendimento(unidade, cadastros), true);
  });

  test("Sem cobrança e sem débito em aberto não pode iniciar", () => {
    const unidade: Pick<Unidade, "id" | "status" | "situacao"> = {
      id: 10,
      status: "Ativa",
      situacao: SITUACAO_COBRANCA_PADRAO,
    };
    assert.equal(unidadePodeIniciarAtendimento(unidade, baseCadastros()), false);
  });

  test("Inativa não pode iniciar", () => {
    const unidade: Pick<Unidade, "id" | "status" | "situacao"> = {
      id: 10,
      status: "Inativa",
      situacao: "Em cobrança",
    };
    assert.equal(unidadePodeIniciarAtendimento(unidade, baseCadastros()), false);
  });
});