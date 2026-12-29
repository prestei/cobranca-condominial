import assert from "node:assert/strict";
import test from "node:test";
import {
  cidadeUfLinhaDataMinuta,
  comarcaForoMinuta,
} from "./variaveis";
import type { Condominio } from "@/data/catalogo";

const cond = (cidade: string, estado: string) =>
  ({ cidade, estado } as Condominio);

test("cidadeUfLinhaDataMinuta e comarcaForoMinuta usam cadastro do condomínio", () => {
  const c = cond("Salvador", "BA");
  assert.equal(cidadeUfLinhaDataMinuta(c), "Salvador-BA");
  assert.equal(comarcaForoMinuta(c), "Salvador- BA");
});

test("localidade minuta — sem condomínio", () => {
  assert.equal(cidadeUfLinhaDataMinuta(undefined), "");
  assert.equal(comarcaForoMinuta(undefined), "");
});