import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { promisify } from "node:util";
import { inflateRawSync, inflateSync } from "node:zlib";

import PizZip from "pizzip";

import { converterDocxParaPdfLocal, libreOfficePdfDisponivel } from "./docx-para-pdf-local";
import {
  achatarAlternateContentWordXml,
  caminhosMidiaCabecalhoNoZip,
  CIFRAO_FULLWIDTH_GOOGLE,
  colapsarEspacoParagrafoUnicoAnexoINoXml,
  colapsarIdentificacaoAdvogadoRepetidaNoXml,
  gerarOoxmlTabelaAnexo,
  preprocessarXmlModeloLegadoMinuta,
  removerMarcasDeRevisaoWordXml,
  sanitizarXmlWordParaPdf,
  substituirCifraoAsciiPorFullwidthNoXml,
  TAMANHO_FONTE_TABELA_ANEXO_PDF_PT,
} from "./docx";

const execFileAsync = promisify(execFile);

function montarDocxMinimo(documentXml: string): ArrayBuffer {
  const zip = new PizZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );
  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`,
  );
  zip.file("word/document.xml", documentXml);
  return zip.generate({ type: "arraybuffer", compression: "DEFLATE" });
}

function tamanhosFonteTfNoPdf(bytes: ArrayBuffer): number[] {
  const raw = Buffer.from(bytes).toString("latin1");
  const tamanhos = new Set<number>();
  const coletar = (texto: string) => {
    for (const m of texto.matchAll(/([0-9]+(?:\.[0-9]+)?)\s+Tf/g)) {
      tamanhos.add(Number(m[1]));
    }
  };
  coletar(raw);
  for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const payload = Buffer.from(m[1], "latin1");
    coletar(payload.toString("latin1"));
    for (const fn of [inflateSync, inflateRawSync]) {
      try {
        coletar(fn(payload).toString("latin1"));
        break;
      } catch {
        /* próximo */
      }
    }
  }
  return [...tamanhos].sort((a, b) => a - b);
}

async function textoPdf(bytes: ArrayBuffer): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "minuta-pdf-assert-"));
  const pdfPath = join(dir, "t.pdf");
  try {
    await writeFile(pdfPath, Buffer.from(bytes));
    try {
      const { stdout } = await execFileAsync("pdftotext", ["-layout", pdfPath, "-"], { timeout: 15_000 });
      return String(stdout);
    } catch {
      return Buffer.from(bytes).toString("latin1");
    }
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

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

  test("colapsa R$$ no XML enviado ao PDF", () => {
    const xml = "<w:t>R$$675,60</w:t>";
    const out = sanitizarXmlWordParaPdf(`<w:p><w:r>${xml}</w:r></w:p>`);
    assert.equal(out.includes("R$$"), false);
    assert.equal(out.includes("R$675,60"), true);
  });

  test("Drive: ASCII $ vira fullwidth para o conversor não duplicar", () => {
    const xml = "<w:t>R$675,60</w:t>";
    const out = substituirCifraoAsciiPorFullwidthNoXml(xml);
    assert.equal(out.includes("R$"), false);
    assert.equal(out.includes(`R${CIFRAO_FULLWIDTH_GOOGLE}675,60`), true);
  });

  test("sanitizarXmlWordParaPdf aplica revisão e deixa um único R$", () => {
    const xml =
      '<w:p><w:del><w:r><w:delText>x</w:delText></w:r></w:del><w:r><w:t>R$$675,60</w:t></w:r></w:p>';
    const out = sanitizarXmlWordParaPdf(xml);
    assert.equal(out.includes("w:del"), false);
    assert.equal(out.includes("R$$"), false);
    assert.equal(out.includes("R$675,60"), true);
  });

  test("Anexo I no PDF usa w:sz em half-points do tamanho configurado", () => {
    const xml = gerarOoxmlTabelaAnexo(
      {
        tituloUnidade: "101",
        linhas: [
          {
            vencimento: "10/06/26",
            comp: "06/2026",
            cod: "",
            descricao: "Cotas",
            valor: "675,60",
            juros: "0,00",
            multa: "0,00",
            atualiz: "0,00",
            honor: "0,00",
            total: "675,60",
          },
        ],
        totais: {
          valor: "675,60",
          juros: "0,00",
          multa: "0,00",
          atualiz: "0,00",
          honor: "0,00",
          total: "675,60",
        },
      },
      { tamanhoFontePt: TAMANHO_FONTE_TABELA_ANEXO_PDF_PT },
    );
    const half = String(Math.round(TAMANHO_FONTE_TABELA_ANEXO_PDF_PT * 2));
    assert.equal(xml.includes(`<w:sz w:val="${half}"/>`), true);
    assert.equal(xml.includes(`<w:szCs w:val="${half}"/>`), true);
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

describe("LibreOffice PDF a partir do DOCX sanitizado", () => {
  test("R$675,60 não vira R$$ e a tabela leva w:sz do PDF", async (t) => {
    if (!(await libreOfficePdfDisponivel())) {
      t.skip("LibreOffice (soffice) não está instalado");
      return;
    }
    const half = String(Math.round(TAMANHO_FONTE_TABELA_ANEXO_PDF_PT * 2));
    const tabela = gerarOoxmlTabelaAnexo(
      {
        tituloUnidade: "101",
        linhas: [
          {
            vencimento: "10/06/26",
            comp: "06/2026",
            cod: "",
            descricao: "Cotas",
            valor: "675,60",
            juros: "0,00",
            multa: "0,00",
            atualiz: "0,00",
            honor: "0,00",
            total: "675,60",
          },
        ],
        totais: {
          valor: "675,60",
          juros: "0,00",
          multa: "0,00",
          atualiz: "0,00",
          honor: "0,00",
          total: "675,60",
        },
      },
      { tamanhoFontePt: TAMANHO_FONTE_TABELA_ANEXO_PDF_PT },
    );
    assert.equal(tabela.includes(`<w:sz w:val="${half}"/>`), true);

    const xml = sanitizarXmlWordParaPdf(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>reconhece a dívida no valor de R$$675,60</w:t></w:r></w:p>
    ${tabela}
    <w:sectPr/>
  </w:body>
</w:document>`,
    );
    assert.equal(xml.includes("R$$"), false);
    assert.equal(xml.includes("R$675,60"), true);

    const pdf = await converterDocxParaPdfLocal(montarDocxMinimo(xml));
    const texto = await textoPdf(pdf);
    assert.equal(texto.includes("R$$"), false);
    assert.match(texto, /R\$\s*675,60/);
    const fontes = tamanhosFonteTfNoPdf(pdf);
    assert.ok(
      fontes.includes(TAMANHO_FONTE_TABELA_ANEXO_PDF_PT),
      `fonte da tabela ${TAMANHO_FONTE_TABELA_ANEXO_PDF_PT}pt ausente no PDF (Tf: ${fontes.join(", ") || "nenhum"})`,
    );
  });
});
