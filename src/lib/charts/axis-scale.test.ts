import assert from "node:assert/strict";
import test from "node:test";
import { escalaEixoYContagem, escalaEixoYPercentagem } from "@/lib/charts/axis-scale";

test("escala de contagem usa marcas arredondadas", () => {
  const { teto, marcas } = escalaEixoYContagem(373, 4);
  assert.equal(teto % 50 === 0 || teto % 100 === 0, true);
  assert.equal(marcas[marcas.length - 1], 0);
  assert.equal(marcas[0], teto);
  for (const marca of marcas) {
    assert.equal(Number.isInteger(marca), true);
  }
});

test("escala com poucos registros não zera o teto", () => {
  const { teto, marcas } = escalaEixoYContagem(8, 4);
  assert.ok(teto >= 8);
  assert.deepEqual(marcas[marcas.length - 1], 0);
});

test("escala percentual usa passos de 5 quando o pico é baixo", () => {
  const { teto, marcas } = escalaEixoYPercentagem(12.8, 4);
  assert.equal(teto, 15);
  assert.deepEqual(marcas, [15, 10, 5, 0]);
});

test("escala percentual alta fixa teto em 100%", () => {
  const { teto, marcas } = escalaEixoYPercentagem(93.7, 4);
  assert.equal(teto, 100);
  assert.deepEqual(marcas, [100, 75, 50, 25, 0]);
});