import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  etiquetaComemoracaoHome,
  tituloDestaqueComemoracao,
} from "@/shared/lib/comemoracao-home-cartao";
import { resolverComemoracaoHome } from "@/shared/lib/comemoracao-home";
import { isoOperacionalParaInstant } from "@/lib/datetime/fuso-operacional";

describe("comemoracao-home-cartao", () => {
  test("ano novo 30/12: Que venha ano seguinte sem etiqueta de contagem", () => {
    const ref = isoOperacionalParaInstant("2026-12-30T12:00:00");
    const c = resolverComemoracaoHome(ref);
    assert.ok(c);
    assert.equal(tituloDestaqueComemoracao(c, ref), "Que venha 2027");
    assert.equal(etiquetaComemoracaoHome(c, ref), "");
  });

  test("natal véspera", () => {
    const ref = isoOperacionalParaInstant("2026-12-24T12:00:00");
    const c = resolverComemoracaoHome(ref);
    assert.ok(c);
    assert.equal(etiquetaComemoracaoHome(c, ref), "Véspera de Natal");
  });
});