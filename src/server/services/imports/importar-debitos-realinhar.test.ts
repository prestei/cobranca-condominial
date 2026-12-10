import assert from "node:assert/strict";
import test from "node:test";
import { realinharIdsCadastroDebitoImportRow, type DebitoImportRow } from "@/lib/importacoes/importar-debitos-planilha";

function payloadBase(): DebitoImportRow {
  return {
    condominioId: 9001,
    unidadeId: 8001,
    referencia: "2024-01",
    descricao: "Cota",
    dataVencimento: "2024-01-10",
    valor: "100.00",
    valorOriginal: "100.00",
    multa: "0.00",
    juros: "0.00",
    correcao: "0.00",
    honorarios: "54.56",
    valorAtualizado: "100.00",
    status: "Vencido",
    dataPagamento: "",
    valorPago: "",
    identificadorExterno: "",
    honorarios: "",
  };
}

test("realinharIdsCadastroDebitoImportRow mantém payload quando IDs já existem no banco", () => {
  const payload = payloadBase();
  const cadastros = {
    condominios: [{ id: 9001, nome: "Floratta", identificadorExterno: "IMPORT-FLORATTA" }],
    unidades: [{ id: 8001, condominioId: 9001, identificacao: "MB-0102", bloco: "MB", status: "Ativa" }],
  };
  assert.deepEqual(realinharIdsCadastroDebitoImportRow(payload, cadastros, cadastros), payload);
});

test("realinharIdsCadastroDebitoImportRow troca IDs da prévia pelos do PostgreSQL", () => {
  const payload = payloadBase();
  const sessao = {
    condominios: [{ id: 9001, nome: "Floratta", identificadorExterno: "IMPORT-FLORATTA" }],
    unidades: [{ id: 8001, condominioId: 9001, identificacao: "MB-0102", bloco: "MB", status: "Ativa" }],
  };
  const atual = {
    condominios: [{ id: 42, nome: "Floratta", identificadorExterno: "IMPORT-FLORATTA" }],
    unidades: [{ id: 17, condominioId: 42, identificacao: "MB-0102", bloco: "MB", status: "Ativa" }],
  };
  const realinhado = realinharIdsCadastroDebitoImportRow(payload, atual, sessao);
  assert.equal(realinhado.condominioId, 42);
  assert.equal(realinhado.unidadeId, 17);
  assert.equal(realinhado.referencia, "2024-01");
});