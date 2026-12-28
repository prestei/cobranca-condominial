import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { limitarNegritoClausula1NoXml } from "./docx";
import { QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO } from "./termos-neutros-minuta";

function paragrafo(texto: string, negritoTodo = true): string {
  const rPr = negritoTodo ? "<w:rPr><w:b/></w:rPr>" : "";
  return `<w:p><w:pPr><w:b/></w:pPr><w:r>${rPr}<w:t xml:space="preserve">${texto}</w:t></w:r></w:p>`;
}

function textosNegrito(xml: string): string[] {
  return [...xml.matchAll(/<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g)]
    .filter((m) => /<w:b\b/i.test(m[1]))
    .map((m) => (m[1].match(/<w:t[^>]*>([^<]*)<\/w:t>/) ?? [])[1] ?? "");
}

describe("limitarNegritoClausula1NoXml", () => {
  test("mantém negrito só no título da cláusula 1ª e no valor em R$", () => {
    const texto =
      "CLÁUSULA 1ª – A CONDÔMINA DEVEDORA reconhece a dívida no valor de R$342,36 (trezentos e quarenta e dois reais e trinta e seis centavos) referente às taxas condominiais.";
    const xml = `<w:document><w:body>${paragrafo(texto)}</w:body></w:document>`;
    const novo = limitarNegritoClausula1NoXml(xml);

    assert.deepEqual(textosNegrito(novo), ["CLÁUSULA 1ª – A CONDÔMINA DEVEDORA", "R$342,36"]);
    assert.match(novo, /reconhece a dívida no valor de /);
    assert.doesNotMatch(novo, /<w:pPr>[^<]*<w:b\b/);
  });

  test("reconhece título neutro O(A) CONDÔMINO(A) DEVEDOR(A)", () => {
    const texto =
      `CLÁUSULA 1ª – ${QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO} reconhece a dívida no valor de R$100,00 (cem reais).`;
    const xml = `<w:document><w:body>${paragrafo(texto)}</w:body></w:document>`;
    const novo = limitarNegritoClausula1NoXml(xml);
    assert.deepEqual(textosNegrito(novo), [`CLÁUSULA 1ª – ${QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO}`, "R$100,00"]);
  });

  test("não altera cláusulas seguintes", () => {
    const outras =
      "CLÁUSULA 2ª – A CONDÔMINA DEVEDORA pagará no valor de R$57,06.";
    const xml = `<w:document><w:body>${paragrafo(outras)}</w:body></w:document>`;
    assert.equal(limitarNegritoClausula1NoXml(xml), xml);
  });
});
