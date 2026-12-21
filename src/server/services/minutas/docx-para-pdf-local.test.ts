import assert from "node:assert/strict";
import JSZip from "jszip";
import { describe, test } from "node:test";
import { converterDocxParaPdfLocal } from "@/lib/minutas/docx-para-pdf-local";

async function docxMinimo(): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/document.xml",
    '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>teste</w:t></w:r></w:p></w:body></w:document>',
  );
  return zip.generateAsync({ type: "arraybuffer" });
}

describe("docx-para-pdf-local", () => {
  test("converte DOCX em PDF quando soffice está disponível", async (t) => {
    try {
      const { spawnSync } = await import("node:child_process");
      const probe = spawnSync("soffice", ["--version"], { encoding: "utf8" });
      if (probe.status !== 0) {
        t.skip("soffice não disponível");
        return;
      }
    } catch {
      t.skip("soffice não disponível");
      return;
    }
    const docx = await docxMinimo();
    const pdf = await converterDocxParaPdfLocal(docx);
    assert.ok(pdf.byteLength > 500);
    const header = Buffer.from(pdf.slice(0, 5)).toString("ascii");
    assert.equal(header, "%PDF-");
  });
});