import assert from "node:assert/strict";
import { describe, test } from "node:test";

import PizZip from "pizzip";

import {
  achatarAlternateContentWordXml,
  caminhosMidiaCabecalhoNoZip,
  colapsarEspacoParagrafoUnicoAnexoINoXml,
  colapsarIdentificacaoAdvogadoRepetidaNoXml,
  preprocessarXmlModeloLegadoMinuta,
  protegerSimboloRealContraEquacaoGoogleXml,
  removerMarcasDeRevisaoWordXml,
  sanitizarXmlWordParaPdf,
} from "./docx";

describe("sanitização DOCX para PDF", () => {
  test("remove texto em w:del (Word esconde; Google Docs mostra e duplica)", () => {
    const xml =
      '<w:p><w:del><w:r><w:delText>DANIEL CÂMERA JORGE OAB-BA 23-242, brasileiro, inscrito no CPF sob o n° </w:delText></w:r></w:del>' +
      "<w:ins><w:r><w:t>005.625.515-22</w:t></w:r></w:ins></w:p>";
    const out = removerMarcasDeRevisaoWordXml(xml);
    assert.equal(out.includes("DANIEL CÂMERA"), false);
    assert.equal(out.includes("005.625.515-22"), true);
    assert.equal(out.includes("<w:ins>"), false);
  });

  test("mantém só o Choice de mc:AlternateContent", () => {
    const xml =
      "<mc:AlternateContent><mc:Choice><w:t>uma vez</w:t></mc:Choice><mc:Fallback><w:t>uma vez</w:t></mc:Fallback></mc:AlternateContent>";
    const out = achatarAlternateContentWordXml(xml);
    assert.equal(out, "<w:t>uma vez</w:t>");
  });

  test("tira o prefixo do advogado antes de [ADVOGADO_CPF]", () => {
    const xml =
      "<w:t>para o advogado DANIEL CÂMERA JORGE OAB-BA 23-242, brasileiro, inscrito no CPF sob o n° [ADVOGADO_CPF]</w:t>";
    const out = preprocessarXmlModeloLegadoMinuta(xml);
    assert.equal(out.includes("[ADVOGADO_CPF]"), true);
    assert.equal(out.includes("DANIEL CÂMERA JORGE OAB-BA"), false);
  });

  test("colapsa identificação do advogado repetida no mesmo parágrafo", () => {
    const frase =
      "DANIEL CÂMERA JORGE OAB-BA 23-242, brasileiro, inscrito no CPF sob o n°";
    const xml = `<w:p><w:r><w:t>${frase} ${frase} 005.625.515-22</w:t></w:r></w:p>`;
    const out = colapsarIdentificacaoAdvogadoRepetidaNoXml(xml);
    assert.equal((out.match(/DANIEL CÂMERA JORGE/g) || []).length, 1);
    assert.equal(out.includes("005.625.515-22"), true);
  });

  test("protege R$ contra equação do Google Docs", () => {
    const xml = "<w:t>R$57,06</w:t>";
    const out = protegerSimboloRealContraEquacaoGoogleXml(xml);
    assert.equal(out.includes("R$\u2060"), true);
    assert.equal(out.includes("57,06"), true);
  });

  test("sanitizarXmlWordParaPdf aplica revisão + R$", () => {
    const xml =
      '<w:p><w:del><w:r><w:delText>x</w:delText></w:r></w:del><w:r><w:t>R$57,06</w:t></w:r></w:p>';
    const out = sanitizarXmlWordParaPdf(xml);
    assert.equal(out.includes("w:del"), false);
    assert.equal(out.includes("R$\u2060"), true);
  });
});

describe("caminhosMidiaCabecalhoNoZip", () => {
  test("resolve PNG do timbrado via r:embed no header", () => {
    const zip = new PizZip();
    zip.file(
      "word/header1.xml",
      '<w:hdr><w:p><w:r><w:drawing><a:blip r:embed="rId1"/></w:drawing></w:r></w:p></w:hdr>',
    );
    zip.file(
      "word/_rels/header1.xml.rels",
      '<Relationships><Relationship Id="rId1" Type="image" Target="../media/image1.png"/></Relationships>',
    );
    assert.deepEqual(caminhosMidiaCabecalhoNoZip(zip), ["word/media/image1.png"]);
  });
});

describe("colapsarEspacoParagrafoUnicoAnexoINoXml", () => {
  test("remove parágrafos vazios e deixa só uma quebra entre Parágrafo Único e Anexo I", () => {
    const xml =
      "<w:document><w:body>" +
      '<w:p><w:pPr><w:spacing w:after="400"/></w:pPr><w:r><w:t>Parágrafo Único. A CONDÔMINA DEVEDORA, em decorrência da dívida ora confessada, promete e se obriga a pagar o débito:</w:t></w:r></w:p>' +
      "<w:p><w:r><w:t></w:t></w:r></w:p>" +
      "<w:p><w:pPr></w:pPr></w:p>" +
      '<w:p><w:pPr><w:spacing w:before="360"/></w:pPr><w:r><w:t>Anexo I–Composição do débito:</w:t></w:r></w:p>' +
      "</w:body></w:document>";
    const out = colapsarEspacoParagrafoUnicoAnexoINoXml(xml);
    assert.equal((out.match(/<w:p\b/g) || []).length, 2);
    assert.match(out, /Parágrafo Único[\s\S]*?<\/w:p><w:p[\s\S]*Anexo I/);
    assert.match(out, /w:after="0"/);
    assert.match(out, /w:before="0"/);
  });
});
