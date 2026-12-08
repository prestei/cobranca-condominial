import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { agruparRetornosPorUnidade } from "@/shared/lib/agrupar-retornos-por-unidade";

describe("agruparRetornosPorUnidade", () => {
  test("mantém só o retorno mais urgente por unidade", () => {
    const itens = [
      { unidadeId: 3, dataPrevista: "2030-06-15", situacaoAgenda: "agendado", atendimentoId: "a" },
      { unidadeId: 3, dataPrevista: "2026-12-07T14:00:00", situacaoAgenda: "hoje", atendimentoId: "b" },
      { unidadeId: 1, dataPrevista: "2026-12-08", situacaoAgenda: "hoje", atendimentoId: "c" },
    ];
    const resultado = agruparRetornosPorUnidade(itens);
    assert.equal(resultado.length, 2);
    const unidade3 = resultado.find((item) => item.unidadeId === 3);
    assert.equal(unidade3?.situacaoAgenda, "hoje");
    assert.equal(unidade3?.retornosAdicionais, 1);
  });
});