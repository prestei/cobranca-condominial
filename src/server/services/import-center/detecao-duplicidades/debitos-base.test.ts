import assert from "node:assert";
import { test } from "node:test";
import type { Debito } from "@/data/catalogo";
import type { DebitoImportRow } from "@/lib/importacoes/importar-debitos-planilha";
import {
  debitoJaNaBaseIdentico,
  detectarDuplicidadeDebito,
  encontrarDebitoCorrespondente,
} from "@/lib/importacao-centro/detecao-duplicidades/debitos";

function debitoCadastro(partial: Partial<Debito> & Pick<Debito, "id" | "unidadeId">): Debito {
  return {
    condominioId: 10,
    referencia: "06/2026",
    dataVencimento: "2026-06-10",
    valor: "13,77",
    valorAtualizado: "20,00",
    descricao: "Juros",
    identificadorExterno: "604156",
    status: "Em aberto",
    origem: "Superlógica",
    responsavel: "",
    honorarios: "",
    fonteValores: "origem",
    atualizadoEm: "",
    situacaoInadimplencia: "Ativa",
    usuarioPrescricaoId: null,
    prescritoEm: "",
    justificativaPrescricao: "",
    situacaoOperacional: "Em aberto",
    situacaoOperacionalAlteradaEm: "",
    usuarioSituacaoOperacionalId: null,
    ...partial,
  };
}

function linhaImport(partial: Partial<DebitoImportRow>): DebitoImportRow {
  return {
    condominioId: 10,
    unidadeId: 1,
    referencia: "06/2026",
    dataVencimento: "2026-06-10",
    valor: "13,77",
    valorAtualizado: "20,00",
    descricao: "Juros",
    identificadorExterno: "604156",
    status: "Em aberto",
    origem: "Superlógica",
    responsavel: "",
    ...partial,
  };
}

test("mesmo código externo em unidades diferentes não corresponde na base", () => {
  const debitos = [debitoCadastro({ id: 1, unidadeId: 1 })];
  const outraUnidade = encontrarDebitoCorrespondente(debitos, linhaImport({ unidadeId: 2 }));
  assert.equal(outraUnidade.debito, undefined);
});

test("chave natural idêntica na mesma unidade marca correspondência exata", () => {
  const debitos = [debitoCadastro({ id: 1, unidadeId: 1 })];
  const detecao = detectarDuplicidadeDebito(linhaImport({ unidadeId: 1 }), debitos);
  assert.equal(detecao.correspondencia, "exata");
  assert.equal(debitoJaNaBaseIdentico(debitos[0]!, linhaImport({ unidadeId: 1 })), true);
});

test("mesma unidade com competência distinta não é já na base", () => {
  const debitos = [debitoCadastro({ id: 1, unidadeId: 1 })];
  const detecao = detectarDuplicidadeDebito(linhaImport({ unidadeId: 1, referencia: "07/2026" }), debitos);
  assert.equal(detecao.correspondencia, "nenhuma");
  assert.equal(debitoJaNaBaseIdentico(debitos[0]!, linhaImport({ unidadeId: 1, referencia: "07/2026" })), false);
});

test("mesma chave natural com encargos atualizados marca possível atualização", () => {
  const debitos = [debitoCadastro({ id: 1, unidadeId: 1, valorAtualizado: "18,00" })];
  const detecao = detectarDuplicidadeDebito(linhaImport({ unidadeId: 1, valorAtualizado: "20,00" }), debitos);
  assert.equal(detecao.correspondencia, "possivel");
  assert.equal(detecao.registroExistenteId, 1);
  assert.equal(detecao.acaoPadrao, "atualizar_existente");
  assert.ok(detecao.criteriosDivergentes?.includes("valorAtualizado"));
});