import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  extrairDocumentoFiscalContato,
  interpretarPdfContatosUnidades,
  normalizarTelefoneRelatorioContato,
} from "@/lib/importacoes/contatos-unidades/interpretar-relatorio-contatos";

const fixture = path.join(
  process.cwd(),
  "src/test/fixtures/relatorio-contatos-unidades-floratta.pdf",
);

test("telefone — DDD com zero de longa distância (075)", () => {
  assert.equal(normalizarTelefoneRelatorioContato("(075)98108-6270"), "(75) 98108-6270");
});

test("documento fiscal — não confunde celular com CPF", () => {
  const celular = "(31) 99999-1234";
  assert.equal(extrairDocumentoFiscalContato(`Rua A 100 ${celular}`), null);
  assert.equal(extrairDocumentoFiscalContato("CNPJ 12.345.678/0001-95"), "12345678000195");
});

test("relatório contatos das unidades — PDF Floratta", async () => {
  const buffer = readFileSync(fixture);
  const resultado = await interpretarPdfContatosUnidades(buffer);
  assert.ok(resultado);
  assert.ok(resultado.linhas.length > 10, `linhas=${resultado.linhas.length}`);
  const pedro = resultado.linhas.find((l) => /pedro lucas/i.test(l.nome));
  assert.equal(pedro?.unidade, "001 01");
  assert.equal(pedro?.tipoVinculo, "Proprietario");
  assert.match(pedro?.tipoRelatorio ?? "", /propriet/i);
  assert.match(pedro?.email ?? "", /@/);
  assert.match(pedro?.telefone ?? "", /\(75\)\s*98108-6270/);
  assert.equal("whatsapp" in (pedro ?? {}), false);
  assert.equal(pedro?.cpfCnpj, "05701227596");
  const telPedro = (pedro?.telefone ?? "").replace(/\D/g, "");
  const docPedro = (pedro?.cpfCnpj ?? "").replace(/\D/g, "");
  if (docPedro.length === 11 && telPedro.length >= 10) {
    assert.notEqual(docPedro, telPedro, "CPF não pode ser o mesmo dígito do telefone");
    assert.notEqual(docPedro, telPedro.slice(-11));
  }
  const dependentes001 = resultado.linhas.filter(
    (l) => l.unidade === "001 01" && /dependente/i.test(l.tipoRelatorio),
  );
  assert.ok(dependentes001.length >= 1, "deve haver dependentes na unidade 001 01");
  assert.equal(resultado.matriz[0]?.includes("Tipo"), true);
});