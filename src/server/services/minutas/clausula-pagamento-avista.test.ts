import assert from "node:assert/strict";
import test from "node:test";
import {
  dataVencimentoItemBCondominioAvista,
  minutaEhPagamentoAvista,
  montarFraseItemBCondominioAvista,
  normalizarClausulaPagamentoAvistaNoXml,
  reescreverTextoItemBAvista,
} from "./clausula-pagamento-avista";

const VARIAVEIS_AVISTA = {
  QTD_PARCELAS: "1",
  VALOR_PARCELA: "R$1.458,12",
  VALOR_PARCELA_EXTENSO: "hum mil quatrocentos e cinquenta e oito reais e doze centavos",
  PRIMEIRO_VENCIMENTO: "28/12/2026",
};

test("minutaEhPagamentoAvista — só quantidade 1", () => {
  assert.equal(minutaEhPagamentoAvista({ QTD_PARCELAS: "1" }), true);
  assert.equal(minutaEhPagamentoAvista({ QTD_PARCELAS: "4" }), false);
  assert.equal(minutaEhPagamentoAvista({ QTD_PARCELAS: "—" }), false);
});

test("montarFraseItemBCondominioAvista — padrão do modelo à vista", () => {
  const frase = montarFraseItemBCondominioAvista({
    VALOR_PARCELA: "R$259,58",
    VALOR_PARCELA_EXTENSO: "duzentos e cinquenta e nove reais e cinquenta e oito centavos",
    PRIMEIRO_VENCIMENTO: "09/11/2026",
  });
  assert.equal(
    frase,
    "A importância de R$259,58 (duzentos e cinquenta e nove reais e cinquenta e oito centavos), para o CONDOMÍNIO CREDOR, a ser recebida por meio de boleto bancário, com vencimento para o dia 09/11/2026.",
  );
});

test("dataVencimentoItemBCondominioAvista — fallback vencimento honorários", () => {
  assert.equal(
    dataVencimentoItemBCondominioAvista({
      PRIMEIRO_VENCIMENTO: "—",
      VENCIMENTO_BOLETO_HONORARIOS: "com vencimento para o dia 09/11/2026",
    }),
    "09/11/2026",
  );
});

test("reescreverTextoItemBAvista — não altera parcelado (4 parcelas)", () => {
  const parcelado =
    "b) Mais 4 (quatro) parcelas no valor de R$137,25 (cento e trinta e sete reais) CONDOMÍNIO CREDOR, a ser recebido por meio de boletos bancários, com o vencimento para todo dia 4 dos meses subsequentes.";
  assert.equal(
    reescreverTextoItemBAvista(parcelado, "A importância de R$1,00 (um real), para o CONDOMÍNIO CREDOR."),
    parcelado,
  );
});

test("reescreverTextoItemBAvista — modelo produção «parcelas de R$… cada»", () => {
  const antes =
    "b) Mais 1 (um) parcelas de R$1.458,12 (hum mil quatrocentos e cinquenta e oito reais e doze centavos) cada, para o CONDOMÍNIO CREDOR, a ser recebida por meio de boletos bancários, com vencimento para todo o dia 28 dos meses subsequentes.";
  const frase = montarFraseItemBCondominioAvista(VARIAVEIS_AVISTA);
  const depois = reescreverTextoItemBAvista(antes, frase);
  assert.match(depois, /^b\) A importância de R\$1\.458,12/);
  assert.doesNotMatch(depois, /Mais 1/i);
  assert.doesNotMatch(depois, /meses subsequentes/i);
  assert.doesNotMatch(depois, /\bcada\b/i);
});

test("normalizarClausulaPagamentoAvistaNoXml — parágrafo com negrito no valor", () => {
  const xml =
    '<w:p><w:r><w:t xml:space="preserve">b) Mais 1 (um) parcelas de </w:t></w:r>' +
    '<w:r><w:rPr><w:b/></w:rPr><w:t>R$1.458,12</w:t></w:r>' +
    '<w:r><w:t> (hum mil quatrocentos e cinquenta e oito reais e doze centavos) cada, para o CONDOMÍNIO CREDOR, a ser recebida por meio de boletos bancários, com vencimento para todo o dia 28 dos meses subsequentes.</w:t></w:r></w:p>';
  const saida = normalizarClausulaPagamentoAvistaNoXml(xml, VARIAVEIS_AVISTA);
  const visivel = [...saida.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
  assert.doesNotMatch(visivel, /Mais 1/i);
  assert.match(visivel, /A importância de R\$1\.458,12/);
  assert.match(visivel, /vencimento para o dia 28\/12\/2026/);
  assert.match(saida, /<w:b\/>/);
});

test("normalizarClausulaPagamentoAvistaNoXml — ignora quando QTD_PARCELAS é 4", () => {
  const xml =
    '<w:p><w:r><w:t>b) Mais 4 (quatro) parcelas CONDOMÍNIO CREDOR boletos bancários meses subsequentes</w:t></w:r></w:p>';
  const saida = normalizarClausulaPagamentoAvistaNoXml(xml, {
    QTD_PARCELAS: "4",
    VALOR_PARCELA: "R$137,25",
    VALOR_PARCELA_EXTENSO: "x",
    PRIMEIRO_VENCIMENTO: "04/01/2027",
  });
  assert.equal(saida, xml);
});