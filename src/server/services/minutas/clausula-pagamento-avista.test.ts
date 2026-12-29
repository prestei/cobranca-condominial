import assert from "node:assert/strict";
import test from "node:test";
import {
  minutaEhPagamentoAvista,
  montarFraseItemBCondominioAvista,
  normalizarClausulaPagamentoAvistaNoXml,
  reescreverTextoItemBAvista,
} from "./clausula-pagamento-avista";

test("minutaEhPagamentoAvista — só quantidade 1", () => {
  assert.equal(minutaEhPagamentoAvista({ QTD_PARCELAS: "1" }), true);
  assert.equal(minutaEhPagamentoAvista({ QTD_PARCELAS: "4" }), false);
  assert.equal(minutaEhPagamentoAvista({ QTD_PARCELAS: "—" }), false);
});

test("montarFraseItemBCondominioAvista", () => {
  const frase = montarFraseItemBCondominioAvista({
    VALOR_PARCELA: "R$259,58",
    VALOR_PARCELA_EXTENSO: "duzentos e cinquenta e nove reais e cinquenta e oito centavos",
    PRIMEIRO_VENCIMENTO: "09/11/2026",
  });
  assert.match(frase, /A importância de R\$259,58/);
  assert.match(frase, /boleto bancário/);
  assert.match(frase, /com vencimento para o dia 09\/11\/2026/);
  assert.doesNotMatch(frase, /meses subsequentes/i);
});

test("reescreverTextoItemBAvista — não altera parcelado (4 parcelas)", () => {
  const parcelado =
    "b) Mais 4 (quatro) parcelas no valor de R$137,25 (cento e trinta e sete reais) CONDOMÍNIO CREDOR, a ser recebido por meio de boletos bancários, com o vencimento para todo dia 4 dos meses subsequentes.";
  assert.equal(
    reescreverTextoItemBAvista(parcelado, "A importância de R$1,00 (um real.) para o CONDOMÍNIO CREDOR."),
    parcelado,
  );
});

test("reescreverTextoItemBAvista — item b à vista", () => {
  const antes =
    "b) Mais 1 (um) parcelas no valor de R$548,98 (quinhentos e quarenta e oito reais) CONDOMÍNIO CREDOR, a ser recebido por meio de boletos bancários, com o vencimento para todo dia 4 dos meses subsequentes.";
  const frase = montarFraseItemBCondominioAvista({
    VALOR_PARCELA: "R$548,98",
    VALOR_PARCELA_EXTENSO: "quinhentos e quarenta e oito reais e noventa e oito centavos",
    PRIMEIRO_VENCIMENTO: "04/01/2027",
  });
  const depois = reescreverTextoItemBAvista(antes, frase);
  assert.match(depois, /^b\) A importância de R\$548,98/);
  assert.doesNotMatch(depois, /Mais 1/i);
  assert.doesNotMatch(depois, /meses subsequentes/i);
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