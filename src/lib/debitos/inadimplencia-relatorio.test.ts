import assert from "node:assert/strict";
import test from "node:test";
import { somarTotaisDebitos } from "@/components/debitos/inadimplencia-relatorio-table";
import type { Debito } from "@/data/catalogo";

function debitoBase(partial: Partial<Debito>): Debito {
  return {
    id: 1,
    condominioId: 1,
    unidadeId: 1,
    referencia: "01/2024",
    descricao: "TAXA CONDOMINIAL",
    dataVencimento: "2024-01-10",
    valor: "100",
    valorOriginal: "100",
    multa: "2",
    juros: "10",
    correcao: "5",
    valorAtualizado: "",
    status: "Vencido",
    dataPagamento: "",
    valorPago: "",
    origem: "",
    identificadorExterno: "",
    situacaoInadimplencia: "Ativa",
    justificativaPrescricao: "",
    atualizadoEm: "",
    fonteValores: "origem",
    usuarioPrescricaoId: null,
    prescritoEm: "",
    situacaoOperacional: "Em aberto",
    situacaoOperacionalAlteradaEm: "",
    usuarioSituacaoOperacionalId: null,
    ...partial,
  };
}

test("somarTotaisDebitos — proj. rec. usa saldo persistido (valor quando atualizado vazio)", () => {
  const totais = somarTotaisDebitos([debitoBase({ id: 1, valor: "117", valorAtualizado: "" })]);
  assert.equal(totais.valor, 100);
  assert.equal(totais.juros, 10);
  assert.equal(totais.multa, 2);
  assert.equal(totais.correcao, 5);
  assert.equal(totais.projRec, 117);
});

test("somarTotaisDebitos — proj. rec. prioriza valorAtualizado", () => {
  const totais = somarTotaisDebitos([debitoBase({ valorAtualizado: "1230.55" })]);
  assert.equal(totais.projRec, 1230.55);
});