import assert from "node:assert/strict";
import test from "node:test";
import { enderecoDeComponentesGooglePlaces } from "./google-places-endereco-condominio";

test("enderecoDeComponentesGooglePlaces — componentes típicos Brasil", () => {
  const resultado = enderecoDeComponentesGooglePlaces(
    [
      { long_name: "100", short_name: "100", types: ["street_number"] },
      { long_name: "Avenida Oceanica", short_name: "Av. Oceanica", types: ["route"] },
      { long_name: "Ondina", short_name: "Ondina", types: ["political", "sublocality", "sublocality_level_1"] },
      { long_name: "Salvador", short_name: "Salvador", types: ["locality", "political"] },
      { long_name: "Bahia", short_name: "BA", types: ["administrative_area_level_1", "political"] },
      { long_name: "40170-010", short_name: "40170-010", types: ["postal_code"] },
    ],
    "Residencial Exemplo",
  );
  assert.ok(resultado);
  assert.equal(resultado!.cidade, "Salvador");
  assert.equal(resultado!.estado, "BA");
  assert.equal(resultado!.cep, "40170010");
  assert.match(resultado!.logradouro, /Avenida Oceanica/);
  assert.equal(resultado!.complemento, "Ondina");
});