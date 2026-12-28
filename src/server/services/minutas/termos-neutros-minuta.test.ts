import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  FRASE_RESIDENTE_DOMICILIO_NEUTRO,
  normalizarTermosNeutrosMinutaNoTexto,
  normalizarTermosNeutrosMinutaNoXml,
  normalizarTermosNeutrosMinutaParagrafosParaPdfNoXml,
  QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO,
  ROTULO_ASSINATURA_DEVEDOR_NEUTRO,
} from "./termos-neutros-minuta";

describe("normalizarTermosNeutrosMinutaNoTexto", () => {
  test("neutraliza cláusula 1ª e assinatura", () => {
    assert.equal(
      normalizarTermosNeutrosMinutaNoTexto("CLÁUSULA 1ª – A CONDÔMINA DEVEDORA reconhece"),
      `CLÁUSULA 1ª – ${QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO} reconhece`,
    );
    assert.equal(
      normalizarTermosNeutrosMinutaNoTexto("_____ CONDÔMINO DEVEDOR _____"),
      `_____ ${ROTULO_ASSINATURA_DEVEDOR_NEUTRO} _____`,
    );
  });

  test("neutraliza domicílio", () => {
    assert.equal(
      normalizarTermosNeutrosMinutaNoTexto("residente e domiciliada na [DEVEDOR_ENDERECO]"),
      `${FRASE_RESIDENTE_DOMICILIO_NEUTRO} [DEVEDOR_ENDERECO]`,
    );
  });

  test("não duplica (a) em texto já neutro", () => {
    const neutro = `Parágrafo. ${ROTULO_ASSINATURA_DEVEDOR_NEUTRO}, promete pagar.`;
    assert.equal(normalizarTermosNeutrosMinutaNoTexto(neutro), neutro);
  });
});

describe("normalizarTermosNeutrosMinutaNoXml", () => {
  test("ajusta w:t no corpo do DOCX", () => {
    const xml = '<w:p><w:r><w:t>CONDÔMINA DEVEDORA</w:t></w:r></w:p>';
    const out = normalizarTermosNeutrosMinutaNoXml(xml);
    assert.ok(out.includes(ROTULO_ASSINATURA_DEVEDOR_NEUTRO));
  });

  test("texto partido em vários w:r não muda no pipeline DOCX (só w:t isolado)", () => {
    const xml =
      "<w:p>" +
      '<w:r><w:t>CLÁUSULA 1ª – A CONDÔMINA </w:t></w:r>' +
      '<w:r><w:t>DEVEDORA reconhece no valor de R$</w:t></w:r>' +
      '<w:r><w:t>R$675,60</w:t></w:r>' +
      "</w:p>";
    const out = normalizarTermosNeutrosMinutaNoXml(xml);
    assert.ok(out.includes("CONDÔMINA"));
    assert.ok(out.includes("R$"));
  });
});

describe("normalizarTermosNeutrosMinutaParagrafosParaPdfNoXml", () => {
  test("neutraliza cláusula 1ª e colapsa R$ em runs adjacentes (só PDF)", () => {
    const xml =
      "<w:p>" +
      '<w:r><w:t>CLÁUSULA 1ª – A CONDÔMINA </w:t></w:r>' +
      '<w:r><w:t>DEVEDORA reconhece a dívida no valor de R$</w:t></w:r>' +
      '<w:r><w:t>R$675,60</w:t></w:r>' +
      '<w:r><w:t> (extenso).</w:t></w:r>' +
      "</w:p>";
    const out = normalizarTermosNeutrosMinutaParagrafosParaPdfNoXml(xml);
    assert.ok(out.includes(QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO));
    assert.ok(!out.includes("CONDÔMINA DEVEDORA"));
    assert.ok(out.includes("R$675,60"));
    assert.ok(!out.includes("R$$"));
  });
});