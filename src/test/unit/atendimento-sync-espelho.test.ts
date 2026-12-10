import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Atendimento } from "@/data/catalogo";
import { coletarMarcadoresEspelhoProposta, marcadorSincronizacaoProposta } from "@/lib/negociacoes/atendimento-sync";

describe("espelho atendimento ↔ proposta", () => {
  test("coletarMarcadoresEspelhoProposta extrai marcadores da descrição", () => {
    const marcador = marcadorSincronizacaoProposta("abc-123", "criada");
    const ticket = {
      descricao: `Linha 1\n${marcador}`,
    } as Atendimento;
    const set = coletarMarcadoresEspelhoProposta([ticket]);
    assert.equal(set.has(marcador), true);
    assert.equal(set.size, 1);
  });
});