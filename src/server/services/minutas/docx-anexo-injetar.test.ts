import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { AnexoComposicaoDebitos } from "@/lib/minutas/composicao-anexo-debitos";
import {
  gerarOoxmlTabelaAnexo,
  matrizAnexoParaDocx,
  substituirTabelaAnexoNoDocumentXml,
} from "@/lib/minutas/docx-anexo-injetar";

const anexoExemplo: AnexoComposicaoDebitos = {
  tituloUnidade: "MB-0801 - Residencial do Mar",
  linhas: [
    {
      vencimento: "03/05/22",
      comp: "05/2022",
      cod: "",
      descricao: "TAXA CONDOMINIAL",
      valor: "720,00",
      juros: "383,28",
      multa: "14,40",
      atualiz: "91,51",
      honor: "0,00",
      total: "1.209,19",
    },
    {
      vencimento: "03/04/22",
      comp: "04/2022",
      cod: "",
      descricao: "TAXA CONDOMINIAL",
      valor: "720,00",
      juros: "380,00",
      multa: "14,40",
      atualiz: "90,00",
      honor: "0,00",
      total: "1.204,40",
    },
  ],
  totais: {
    valor: "1.440,00",
    juros: "763,28",
    multa: "28,80",
    atualiz: "181,51",
    honor: "0,00",
    total: "2.413,59",
  },
};

describe("docx-anexo-injetar", () => {
  test("matriz inclui título, cabeçalho, todas as linhas e total", () => {
    const matriz = matrizAnexoParaDocx(anexoExemplo);
    assert.equal(matriz[0]?.[0], "MB-0801 - Residencial do Mar");
    assert.equal(matriz[1]?.[0], "Venc.");
    assert.equal(matriz.length, 1 + 1 + 2 + 1); // titulo + cab + 2 linhas + total
    assert.equal(matriz.at(-1)?.[0], "Total");
    assert.equal(matriz.at(-1)?.[9], "2.413,59");
  });

  test("insere a tabela quando o modelo só tem o marcador com espaços", () => {
    const xmlAntigo = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Anexo I-Composição do débito:</w:t></w:r></w:p>
    <w:p><w:r><w:t>[ANEXO COMPOSICAO DEBITOS]</w:t></w:r></w:p>
    <w:p><w:r><w:t>CLÁUSULA 2</w:t></w:r></w:p>
  </w:body>
</w:document>`;
    const xmlNovo = substituirTabelaAnexoNoDocumentXml(xmlAntigo, anexoExemplo);
    assert.match(xmlNovo, /03\/05\/22/);
    assert.match(xmlNovo, /2\.413,59/);
    assert.doesNotMatch(xmlNovo, /ANEXO COMPOSICAO DEBITOS/);
  });

  test("substitui tabela antiga do anexo no document.xml", () => {
    const xmlAntigo = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Anexo I - Composição do débito</w:t></w:r></w:p>
    <w:tbl>
      <w:tr><w:tc><w:p><w:r><w:t>Venc.</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Total</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:tc><w:p><w:r><w:t>03/07/19</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>1.336,12</w:t></w:r></w:p></w:tc></w:tr>
    </w:tbl>
    <w:p><w:r><w:t>CLÁUSULA 2</w:t></w:r></w:p>
  </w:body>
</w:document>`;
  const xmlNovo = substituirTabelaAnexoNoDocumentXml(xmlAntigo, anexoExemplo);
  assert.doesNotMatch(xmlNovo, /03\/07\/19/);
  assert.match(xmlNovo, /03\/05\/22/);
  assert.match(xmlNovo, /03\/04\/22/);
  assert.match(xmlNovo, /2\.413,59/);
  assert.equal((xmlNovo.match(/<w:tr>/g) ?? []).length, matrizAnexoParaDocx(anexoExemplo).length);
  });

  test("ooxml escapa caracteres especiais", () => {
    const tabela = gerarOoxmlTabelaAnexo({
      ...anexoExemplo,
      linhas: [{ ...anexoExemplo.linhas[0]!, descricao: "A & B <teste>" }],
    });
    assert.match(tabela, /A &amp; B &lt;teste&gt;/);
  });

  test("ooxml aplica layout compacto do modelo (Arial 5pt, zebra, sem grade vertical)", () => {
    const tabela = gerarOoxmlTabelaAnexo(anexoExemplo);
    assert.match(tabela, /w:ascii="Arial"/);
    assert.match(tabela, /<w:sz w:val="10"\/>/);
    assert.match(tabela, /w:fill="E4E8EB"/);
    assert.match(tabela, /w:fill="EDF1F4"/);
    assert.match(tabela, /<w:insideV w:val="nil"\/>/);
    assert.match(tabela, /<w:gridSpan w:val="10"\/>/);
  });
});