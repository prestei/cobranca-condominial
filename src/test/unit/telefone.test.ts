import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { digitosTelefone, formatarTelefone } from "@/lib/telefone";

describe("formatarTelefone (máscara de digitação)", () => {
  test("aceita celular 11 dígitos completo", () => {
    assert.equal(formatarTelefone("75991308679"), "(75) 99130-8679");
    assert.equal(formatarTelefone("(75) 99130-8679"), "(75) 99130-8679");
  });

  test("não trunca o último dígito no 10º (não insere 9 extra)", () => {
    let valor = "";
    for (const d of "75991308679") {
      valor = formatarTelefone(valor + d);
    }
    assert.equal(valor, "(75) 99130-8679");
  });

  test("apagar não acumula 9", () => {
    let valor = formatarTelefone("75991308679");
    while (valor.length > 0) {
      valor = formatarTelefone(valor.slice(0, -1));
      assert.doesNotMatch(valor, /9999/);
    }
    assert.equal(valor, "");
  });

  test("fixo 10 dígitos", () => {
    assert.equal(formatarTelefone("7533334444"), "(75) 3333-4444");
  });
});

describe("digitosTelefone", () => {
  test("preserva celular 11 dígitos", () => {
    assert.equal(digitosTelefone("(75) 99130-8679"), "75991308679");
  });

  test("completa 9º dígito só em valor já com 10 dígitos de celular", () => {
    assert.equal(digitosTelefone("7599130867"), "75999130867");
  });
});
