import assert from "node:assert/strict";
import test from "node:test";
import {
  OBSERVACAO_CONDOMINIO_PROVISIONADO,
  OBSERVACAO_CONDOMINIO_PROVISIONADO_CONTATOS,
  condominioProvisionadoNaPrevia,
  responsavelProvisionadoNaPrevia,
} from "./provisionamento-previa";

test("prévia de débitos: condomínio IMPORT- da inadimplência é reversível", () => {
  assert.equal(
    condominioProvisionadoNaPrevia({
      identificadorExterno: "IMPORT-FLORATTA",
      observacao: OBSERVACAO_CONDOMINIO_PROVISIONADO,
    }),
    true,
  );
});

test("importação de contatos confirmada não entra na reversão de prévia de débitos", () => {
  assert.equal(
    condominioProvisionadoNaPrevia({
      identificadorExterno: "IMPORT-CONDOMINIO-RESIDENCIAL-FLORATTA",
      observacao: OBSERVACAO_CONDOMINIO_PROVISIONADO_CONTATOS,
    }),
    false,
  );
  assert.equal(
    responsavelProvisionadoNaPrevia({
      cpfCnpj: "IMPORT-CONT-43fdd982",
      observacoes: "",
    }),
    false,
  );
});
