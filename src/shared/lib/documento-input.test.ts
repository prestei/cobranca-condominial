import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { formatarCnpjInput, formatarCpfCnpjInput } from "@/lib/documento-input";

describe("documento-input", () => {
  test("CPF e CNPJ na digitação", () => {
    assert.equal(formatarCpfCnpjInput("12345678901"), "123.456.789-01");
    assert.equal(formatarCnpjInput("06141515161661"), "06.141.515/1616-61");
  });

  test("CNPJ limita a 14 dígitos", () => {
    assert.equal(formatarCnpjInput("061415151616616"), "06.141.515/1616-61");
  });
});