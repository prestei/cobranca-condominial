import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  aplicarMascaraDataPtBr,
  isoParaExibicaoDataPtBr,
  parseDataPtBrParaIso,
} from "@/lib/data-input";

describe("data-input pt-BR", () => {
  test("ISO para exibição DD/MM/AAAA", () => {
    assert.equal(isoParaExibicaoDataPtBr("2026-12-20"), "20/12/2026");
    assert.equal(isoParaExibicaoDataPtBr(""), "");
  });

  test("máscara durante digitação", () => {
    assert.equal(aplicarMascaraDataPtBr("20122026"), "20/12/2026");
    assert.equal(aplicarMascaraDataPtBr("20/12/2026"), "20/12/2026");
  });

  test("parse para ISO", () => {
    assert.equal(parseDataPtBrParaIso("20/12/2026"), "2026-12-20");
    assert.equal(parseDataPtBrParaIso(""), "");
    assert.equal(parseDataPtBrParaIso("31/02/2026"), null);
    assert.equal(parseDataPtBrParaIso("20/12"), null);
  });
});