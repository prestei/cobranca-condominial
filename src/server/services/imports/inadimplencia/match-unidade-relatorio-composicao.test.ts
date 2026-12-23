import assert from "node:assert/strict";
import test from "node:test";
import {
  extrairResponsavelDeLinhaComRotuloEmpreendimento,
  linhaPareceCabecalhoUnidadeComposicao,
  matchUnidadeRelatorioComposicao,
} from "@/lib/importacoes/inadimplencia/match-unidade-relatorio-composicao";

test("composição — formatos já conhecidos continuam válidos", () => {
  assert.deepEqual(matchUnidadeRelatorioComposicao("12 - ANA SOUZA"), { codigo: "12", responsavel: "ANA SOUZA" });
  assert.deepEqual(matchUnidadeRelatorioComposicao("002 01 - Luara de Oliveira Feitosa"), {
    codigo: "002-01",
    responsavel: "Luara de Oliveira Feitosa",
  });
  assert.deepEqual(matchUnidadeRelatorioComposicao("001-05 - JOSE DA SILVA"), {
    codigo: "001-05",
    responsavel: "JOSE DA SILVA",
  });
  assert.deepEqual(matchUnidadeRelatorioComposicao("A-0104 - Maria"), { codigo: "A-0104", responsavel: "Maria" });
});

test("composição — número + rótulo textual + responsável (Moradas do Parque II)", () => {
  assert.deepEqual(matchUnidadeRelatorioComposicao("0502 Central Park - Luis Carlos Suzart Silva"), {
    codigo: "0502",
    responsavel: "Luis Carlos Suzart Silva",
  });
  assert.deepEqual(matchUnidadeRelatorioComposicao("0803 Central Park - Thelma Lopes da Silva"), {
    codigo: "0803",
    responsavel: "Thelma Lopes da Silva",
  });
  assert.equal(linhaPareceCabecalhoUnidadeComposicao("0502 Central Park - Luis Carlos Suzart Silva"), true);
});

test("composição — Moradas: número + lote sem traço antes do proprietário", () => {
  assert.deepEqual(matchUnidadeRelatorioComposicao("0701 Hyde Park EDUARDO MENDES GONÇALVES"), {
    codigo: "0701",
    responsavel: "EDUARDO MENDES GONÇALVES",
  });
  assert.equal(
    extrairResponsavelDeLinhaComRotuloEmpreendimento("Hyde Park Cesar Reis Principe Costa"),
    "Cesar Reis Principe Costa",
  );
  assert.equal(
    extrairResponsavelDeLinhaComRotuloEmpreendimento("Hyde Park - Cesar Reis Principe Costa"),
    "Cesar Reis Principe Costa",
  );
  assert.equal(matchUnidadeRelatorioComposicao("Hyde Park - Cesar Reis Principe Costa"), null);
});

test("composição — só o código da unidade na linha (ex. 0803)", () => {
  assert.deepEqual(matchUnidadeRelatorioComposicao("0803"), { codigo: "0803", responsavel: "" });
  assert.deepEqual(matchUnidadeRelatorioComposicao("Unidade: 0803"), { codigo: "0803", responsavel: "" });
  assert.deepEqual(matchUnidadeRelatorioComposicao("0803 - Thelma Lopes da Silva"), {
    codigo: "0803",
    responsavel: "Thelma Lopes da Silva",
  });
});

test("composição — não confunde linha de lançamento ou cabeçalho com unidade", () => {
  assert.equal(
    matchUnidadeRelatorioComposicao("08/09/26 09/2026 582140 Cotas do Mês 990,00 17,49 19,80 0,00 205,46 1.232,75"),
    null,
  );
  assert.equal(matchUnidadeRelatorioComposicao("Inadimplência com composição (detalhado)"), null);
  assert.equal(matchUnidadeRelatorioComposicao("W002C CONDOMINIO MORADAS DO PARQUE II (92)"), null);
});