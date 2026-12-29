import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { usuarioRestritoCarteiraVigente } from "@/lib/permissions/check";
import type { PermissoesCargo } from "@/lib/permissions/modulos";

function perm(parcial: Partial<Record<keyof PermissoesCargo, Partial<Record<string, boolean>>>>): PermissoesCargo {
  return parcial as PermissoesCargo;
}

describe("usuarioRestritoCarteiraVigente", () => {
  test("atendente com condominios.ler continua restrito à carteira RE", () => {
    const atendente = perm({
      atendimentos: { ler: true, criar: true },
      condominios: { ler: true, editar: true },
    });
    assert.equal(usuarioRestritoCarteiraVigente(atendente), true);
  });

  test("advogado não é restrito por RE vigente", () => {
    const advogado = perm({
      atendimentos: { ler: true },
      condominios: { ler: true },
      juridico: { ler: true },
    });
    assert.equal(usuarioRestritoCarteiraVigente(advogado), false);
  });

  test("administradora não é restrita", () => {
    const admin = perm({
      usuarios: { criar: true },
      atendimentos: { ler: true },
    });
    assert.equal(usuarioRestritoCarteiraVigente(admin), false);
  });
});