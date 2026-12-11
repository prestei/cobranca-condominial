import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  auditoriaAberturaFechamentoPeriodoInadimplencia,
  auditoriaSomentePeriodoInadimplencia,
} from "@/lib/auditoria/utils";

describe("auditoria de período de inadimplência fora dos históricos", () => {
  test("campos alterados só periodo_inadimplencia", () => {
    assert.equal(auditoriaSomentePeriodoInadimplencia("periodo_inadimplencia"), true);
    assert.equal(auditoriaSomentePeriodoInadimplencia(" periodo_inadimplencia "), true);
    assert.equal(auditoriaSomentePeriodoInadimplencia("situacao"), false);
    assert.equal(auditoriaSomentePeriodoInadimplencia("periodo_inadimplencia, situacao"), false);
  });

  test("registro de unidade com abertura ou fechamento de período", () => {
    assert.equal(
      auditoriaAberturaFechamentoPeriodoInadimplencia({
        entidade: "unit",
        acao: "UPDATE",
        camposAlterados: "periodo_inadimplencia",
        dadosNovos: JSON.stringify({ periodoInadimplencia: { inicioEm: "2026-01-01" } }),
      }),
      true,
    );
    assert.equal(
      auditoriaAberturaFechamentoPeriodoInadimplencia({
        entidade: "unit",
        acao: "UPDATE",
        camposAlterados: "situacao",
        dadosNovos: JSON.stringify({ situacao: "Em cobrança" }),
      }),
      false,
    );
  });
});