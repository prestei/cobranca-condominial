import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { interpretarConfigDistribuicaoAutomatica } from "@/lib/distribuicao/automatic-config";

describe("interpretarConfigDistribuicaoAutomatica", () => {
  test("ativada false explícita desliga distribuição", () => {
    const config = interpretarConfigDistribuicaoAutomatica({ ativada: false, estrategia: "carga" });
    assert.equal(config.ativada, false);
  });

  test("string false desliga distribuição", () => {
    const config = interpretarConfigDistribuicaoAutomatica({ ativada: "false", estrategia: "rodizio" });
    assert.equal(config.ativada, false);
  });

  test("sem registro usa padrão de fábrica (distribuição ativa, carga)", () => {
    const config = interpretarConfigDistribuicaoAutomatica(null);
    assert.equal(config.ativada, true);
    assert.equal(config.estrategia, "carga");
  });

  test("registro só com estrategia permanece desligado até ativar explicitamente", () => {
    const config = interpretarConfigDistribuicaoAutomatica({ estrategia: "condominio" });
    assert.equal(config.ativada, false);
  });

  test("ativada true explícita liga distribuição", () => {
    const config = interpretarConfigDistribuicaoAutomatica({ ativada: true, estrategia: "volume" });
    assert.equal(config.ativada, true);
    assert.equal(config.estrategia, "volume");
  });
});