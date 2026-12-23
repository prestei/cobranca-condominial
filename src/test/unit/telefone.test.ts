import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  digitosTelefone,
  formatarTelefone,
  formatarTelefoneComCursor,
  formatarTelefoneParaExibicao,
} from "@/lib/telefone";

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

  test("ao apagar celular, mantém máscara de celular (não vira fixo)", () => {
    let valor = formatarTelefone("79882302411");
    assert.equal(valor, "(79) 88230-2411");
    valor = formatarTelefone(valor.slice(0, -1));
    assert.equal(valor, "(79) 88230-241");
  });

  test("remove DDI 55 com mais de 11 dígitos", () => {
    assert.equal(formatarTelefone("5579882302411"), "(79) 88230-2411");
    assert.equal(formatarTelefone("557988230241"), "(79) 88230-241");
  });
});

describe("formatarTelefoneComCursor", () => {
  test("mantém cursor ao editar DDD no início", () => {
    const valor = "(71) 99971-9166";
    const editado = `8${valor}`;
    const { valor: formatado, cursor } = formatarTelefoneComCursor(editado, 1);
    assert.equal(formatado, "(87) 19997-1916");
    assert.equal(formatado.slice(0, cursor), "(8");
  });
});

describe("formatarTelefoneParaExibicao", () => {
  test("alinha exibição com digitosTelefone ao salvar", () => {
    assert.equal(formatarTelefoneParaExibicao("5579882302411"), "(79) 88230-2411");
    assert.equal(formatarTelefoneParaExibicao("7988230241"), "(79) 98823-0241");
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
