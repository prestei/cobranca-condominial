import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { sanitizarFraseComemoracaoHome } from "@/server/services/dashboard/comemoracao-home-frase-ia";

describe("comemoracao-home-frase-ia", () => {
  test("remove travessão longo da frase", () => {
    assert.equal(
      sanitizarFraseComemoracaoHome("Boa virada — sucesso para todos."),
      "Boa virada. sucesso para todos.",
    );
  });
});