import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  FRASE_RESIDENTE_DOMICILIO_NEUTRO,
  normalizarTermosNeutrosMinutaNoTexto,
  normalizarTermosNeutrosMinutaNoXml,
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
});