import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  manterBlocoAssinaturaNaMesmaPaginaXml,
  normalizarBlocoAssinaturaDuasColunasParaPdfXml,
} from "./bloco-assinatura-pagina";

function p(texto: string, flags = "<w:keepNext w:val=\"0\"/><w:keepLines w:val=\"0\"/><w:pageBreakBefore w:val=\"0\"/>"): string {
  return `<w:p><w:pPr>${flags}</w:pPr><w:r><w:t xml:space="preserve">${texto}</w:t></w:r></w:p>`;
}

function documento(...paragrafos: string[]): string {
  return `<w:document><w:body>${paragrafos.join("")}<w:sectPr/></w:body></w:document>`;
}

const CLAUSULA_8 = p("CLÁUSULA 8ª - Em caso de haver ações judiciais, somente será requerida a homologação.");
const ENCERRAMENTO = p(
  "E por assim estarem justas e contratadas, firmando-o na presença das testemunhas abaixo.",
);
const VAZIO = `<w:p><w:pPr><w:keepNext w:val="0"/></w:pPr><w:r></w:r></w:p>`;
const DATA = p("Feira de Santana-BA, 22 de dezembro de 2026.");
const PARTES = p(
  "___________________________________________ ___________________________________________ CONDÔMINA DEVEDORA CONDOMÍNIO CREDOR",
);
const NOME = p("LUCIANA DE LIMA ALMEIDA");
const TESTEMUNHAS = p(
  "___________________________________________ __________________________________________ TESTEMUNHA 01: TESTEMUNHA 02: CPF: CPF:",
);

describe("manterBlocoAssinaturaNaMesmaPaginaXml", () => {
  test("não força quebra de página e mantém as 4 assinaturas juntas", () => {
    const xml = documento(CLAUSULA_8, ENCERRAMENTO, VAZIO, DATA, PARTES, NOME, VAZIO, TESTEMUNHAS);
    const novo = manterBlocoAssinaturaNaMesmaPaginaXml(xml);

    assert.equal((novo.match(/w:type="page"/g) || []).length, 0);
    assert.match(novo, /CLÁUSULA 8ª[\s\S]*justas e contratadas/);

    const aPartirDoBloco = novo.slice(novo.indexOf("justas e contratadas"));
    assert.match(aPartirDoBloco, /<w:keepNext w:val="1"\/>/);
    assert.match(aPartirDoBloco, /<w:keepLines w:val="1"\/>/);

    const idxTes = novo.lastIndexOf("<w:p>", novo.indexOf("TESTEMUNHA 01"));
    const trechoTestemunhas = novo.slice(idxTes);
    assert.match(trechoTestemunhas, /<w:keepNext w:val="0"\/>/);
    assert.match(trechoTestemunhas, /<w:keepLines w:val="1"\/>/);
  });

  test("mantém a última cláusula na mesma página das assinaturas", () => {
    const xml = documento(CLAUSULA_8, VAZIO, ENCERRAMENTO, DATA, PARTES, NOME, VAZIO, TESTEMUNHAS);
    const novo = manterBlocoAssinaturaNaMesmaPaginaXml(xml);
    const trechoClausula = novo.slice(novo.indexOf("CLÁUSULA 8ª"), novo.indexOf("justas e contratadas"));
    assert.match(trechoClausula, /<w:keepNext w:val="1"\/>/);
    assert.match(trechoClausula, /<w:keepLines w:val="1"\/>/);
    const vazioEntre = trechoClausula.slice(trechoClausula.indexOf("</w:p>") + 6);
    assert.match(vazioEntre, /<w:keepNext w:val="1"\/>/);
  });

  test("remove quebra de página já presente no início do bloco", () => {
    const encerramentoComQuebra =
      '<w:p><w:pPr></w:pPr><w:r><w:br w:type="page"/></w:r><w:r><w:t>E por assim estarem justas e contratadas, firmando-o na presença das testemunhas abaixo.</w:t></w:r></w:p>';
    const xml = documento(CLAUSULA_8, encerramentoComQuebra, DATA, PARTES, TESTEMUNHAS);
    const novo = manterBlocoAssinaturaNaMesmaPaginaXml(xml);
    assert.equal((novo.match(/w:type="page"/g) || []).length, 0);
    const trechoClausula = novo.slice(novo.indexOf("CLÁUSULA 8ª"), novo.indexOf("justas e contratadas"));
    assert.match(trechoClausula, /<w:keepNext w:val="1"\/>/);
  });

  test("é idempotente", () => {
    const xml = documento(ENCERRAMENTO, DATA, PARTES, NOME, TESTEMUNHAS);
    const uma = manterBlocoAssinaturaNaMesmaPaginaXml(xml);
    const duas = manterBlocoAssinaturaNaMesmaPaginaXml(uma);
    assert.equal(duas, uma);
    assert.equal((duas.match(/w:type="page"/g) || []).length, 0);
  });

  test("não altera documento sem bloco de assinatura", () => {
    const xml = documento(p("CLÁUSULA 1ª – texto"), p("Parágrafo único."));
    assert.equal(manterBlocoAssinaturaNaMesmaPaginaXml(xml), xml);
  });

  test("reconhece CONDÔMINO DEVEDOR e DATA_ATUAL ainda não preenchida", () => {
    const partes = p("_____ CONDÔMINO DEVEDOR _____ CONDOMÍNIO CREDOR");
    const xml = documento(p("[DATA_ATUAL]."), partes, TESTEMUNHAS);
    const novo = manterBlocoAssinaturaNaMesmaPaginaXml(xml);
    assert.equal((novo.match(/w:type="page"/g) || []).length, 0);
    assert.match(novo, /<w:keepNext w:val="1"\/>/);
  });
});

describe("normalizarBlocoAssinaturaDuasColunasParaPdfXml", () => {
  test("converte tabulação em tabela de duas colunas alinhadas", () => {
    const partes = p(
      "___________________________________________ \t ___________________________________________ CONDÔMINA DEVEDORA \t CONDOMÍNIO CREDOR",
    );
    const xml = documento(CLAUSULA_8, ENCERRAMENTO, DATA, partes, NOME, TESTEMUNHAS);
    const novo = normalizarBlocoAssinaturaDuasColunasParaPdfXml(xml);

    assert.match(novo, /<w:tbl\b/);
    assert.match(novo, /TESTEMUNHA 01:/);
    assert.match(novo, /TESTEMUNHA 02:/);
    assert.equal((novo.match(/>CPF:</g) || []).length, 2);
    assert.match(novo, /LUCIANA DE LIMA ALMEIDA/);
    assert.match(novo, /insideV w:val="none"/);
    assert.doesNotMatch(novo, /<w:pBdr>/);
    assert.match(novo, /_{12,}/);
    assert.match(novo, /<w:t xml:space="preserve">TESTEMUNHA 01:<\/w:t>/);
    assert.match(novo, /<w:t xml:space="preserve">TESTEMUNHA 02:<\/w:t>/);
    assert.match(novo, /<w:t xml:space="preserve">CPF:<\/w:t>[\s\S]*<w:t xml:space="preserve">CPF:<\/w:t>/);
    assert.doesNotMatch(novo, /<w:spacing\b[^>]*\/>\s*<\/w:spacing>/);
    assert.doesNotMatch(novo, /tblStyle/);
  });
});
