import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { pascoaOcidental, resolverComemoracaoHome } from "@/shared/lib/comemoracao-home";
import { isoOperacionalParaInstant } from "@/lib/datetime/fuso-operacional";

function instanteEm(isoData: string) {
  return isoOperacionalParaInstant(`${isoData}T12:00:00`);
}

describe("comemoracao-home", () => {
  test("Páscoa 2026 (5 de abril)", () => {
    assert.deepEqual(pascoaOcidental(2026), { mes: 4, dia: 5 });
  });

  test("véspera e dia de Natal", () => {
    const vespera = resolverComemoracaoHome(instanteEm("2026-12-24"));
    assert.equal(vespera?.id, "natal");
    assert.equal(vespera?.vespera, true);

    const dia = resolverComemoracaoHome(instanteEm("2026-12-25"));
    assert.equal(dia?.id, "natal");
    assert.equal(dia?.vespera, false);
  });

  test("Ano Novo de 30/12 a 01/01", () => {
    const antecipacao = resolverComemoracaoHome(instanteEm("2026-12-30"));
    assert.equal(antecipacao?.id, "ano-novo");
    assert.equal(antecipacao?.fase, "antecipacao");
    assert.equal(antecipacao?.vespera, false);

    const vespera = resolverComemoracaoHome(instanteEm("2026-12-31"));
    assert.equal(vespera?.id, "ano-novo");
    assert.equal(vespera?.fase, "vespera");
    assert.equal(vespera?.vespera, true);

    const dia = resolverComemoracaoHome(instanteEm("2027-01-01"));
    assert.equal(dia?.id, "ano-novo");
    assert.equal(dia?.fase, "dia");
    assert.equal(dia?.vespera, false);
  });

  test("dia comum não exibe comemoração", () => {
    assert.equal(resolverComemoracaoHome(instanteEm("2026-06-15")), null);
  });
});