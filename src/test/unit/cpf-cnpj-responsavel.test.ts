import assert from "node:assert/strict";
import test from "node:test";
import {
  cpfCnpjResponsavelParaExibicaoFormulario,
  sanitizarCpfCnpjResponsavelParaPersistencia,
} from "@/shared/lib/cpf-cnpj-responsavel";

test("sanitizarCpfCnpjResponsavelParaPersistencia descarta marcadores IMPORT-", () => {
  assert.equal(sanitizarCpfCnpjResponsavelParaPersistencia("IMPORT-MARIENE-GUIMARAES-RIOS-COSTA"), "");
  assert.equal(sanitizarCpfCnpjResponsavelParaPersistencia("  IMPORT-CONT-abc  "), "");
  assert.equal(sanitizarCpfCnpjResponsavelParaPersistencia("123.456.789-09"), "123.456.789-09");
});

test("cpfCnpjResponsavelParaExibicaoFormulario oculta provisório na UI", () => {
  assert.equal(cpfCnpjResponsavelParaExibicaoFormulario("IMPORT-X"), "");
});