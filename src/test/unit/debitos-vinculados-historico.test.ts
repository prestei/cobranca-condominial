import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  formatarItemDebitoVinculado,
  itensExibicaoDebitosVinculados,
  linhaTextoDebitosVinculados,
  mapDebitosHistoricoResumo,
  parseListaIdsDebitos,
  textoSemDebitosVinculados,
} from "@/shared/lib/debitos-vinculados-historico";

describe("debitos-vinculados-historico", () => {
  test("parseListaIdsDebitos reconhece lista legada", () => {
    assert.deepEqual(parseListaIdsDebitos("796, 797, 798"), [796, 797, 798]);
    assert.equal(parseListaIdsDebitos("09/2025 · R$ 10"), null);
  });

  test("linhaTextoDebitosVinculados usa competência e valor", () => {
    const porId = mapDebitosHistoricoResumo([
      { id: 1, referencia: "09/2025", dataVencimento: "2025-09-10", valorAtualizado: "150.5" },
      { id: 2, referencia: "10/2025", dataVencimento: "2025-10-10", valorAtualizado: "200" },
    ]);
    const texto = linhaTextoDebitosVinculados([1, 2], porId);
    assert.match(texto, /2 débitos:/);
    assert.match(texto, /09\/2025/);
    assert.match(texto, /10\/2025/);
  });

  test("textoSemDebitosVinculados remove linha da descrição", () => {
    const texto = textoSemDebitosVinculados(
      "Proposta abc\nDébitos vinculados: 1, 2\nValor negociado: R$ 10",
    );
    assert.ok(texto);
    assert.doesNotMatch(texto, /Débitos vinculados/i);
    assert.match(texto, /Valor negociado/);
  });

  test("itensExibicaoDebitosVinculados resolve IDs antigos", () => {
    const porId = mapDebitosHistoricoResumo([
      { id: 796, referencia: "03/2024", valorAtualizado: "100" },
    ]);
    const itens = itensExibicaoDebitosVinculados("796, 797", porId);
    assert.equal(itens.length, 2);
    assert.equal(itens[0], formatarItemDebitoVinculado(porId.get(796)!));
    assert.equal(itens[1], "Débito 797");
  });
});