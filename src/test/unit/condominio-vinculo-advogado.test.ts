import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { condominioVinculadoAoAdvogado, type Cargo, type Condominio, type Usuario } from "@/data/catalogo";

const cargoAdvogado: Cargo = { id: 2, nome: "Advogado", descricao: "", permissaoJson: "" };
const usuarioAdv: Usuario = {
  id: 2,
  codigo: "adv",
  cargoId: 2,
  nome: "adv",
  telefone: "",
  email: "",
  senha: "",
};

const condominioLegado: Condominio = {
  id: 1,
  nome: "Teste",
  identificadorExterno: "X",
  cnpjCredor: "",
  status: "Ativo",
  advogados: ["Dr. João"],
  administradora: "",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  cidade: "",
  estado: "",
  observacao: "",
  delinquencyTrackingDays: null,
};

describe("condominioVinculadoAoAdvogado", () => {
  test("vínculo explícito pelo nome no condomínio", () => {
    const ok = condominioVinculadoAoAdvogado(
      { usuarios: [usuarioAdv], cargos: [cargoAdvogado] },
      { ...condominioLegado, advogados: ["adv"] },
      "adv",
    );
    assert.equal(ok, true);
  });

  test("nome legado com único advogado cadastrado", () => {
    const ok = condominioVinculadoAoAdvogado(
      { usuarios: [usuarioAdv], cargos: [cargoAdvogado] },
      condominioLegado,
      "adv",
    );
    assert.equal(ok, true);
  });

  test("encaminhamento atribuído ao advogado", () => {
    const ok = condominioVinculadoAoAdvogado(
      { usuarios: [usuarioAdv], cargos: [cargoAdvogado] },
      { ...condominioLegado, advogados: ["Outro"] },
      "adv",
      { encaminhamentos: [{ condominioId: 1, advogadoResponsavel: "adv" }] },
    );
    assert.equal(ok, true);
  });
});