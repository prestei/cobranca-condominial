import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import {
  extrairCondominioNomeRelatorioGestao,
  extrairDataBaseRelatorioInadimplencia,
  interpretarTextoRelatorioInadimplenciaGestao,
} from "@/lib/importacoes/inadimplencia/interpretar-relatorio-gestao-condominial";

const TEXTO_SALVADOR_LIFE = `
UNIDADES INADIMPLENTES
Logo Gestão Condominial
Data do Relatório: 12/12/2026
CONDOMINIO: Residencial Salvador Life III
Critério de inadimplência entre 01/06/2026 e 12/12/2026
P-0202
Antonio Carlos Soares Costa Junior
TAXA CONDOMINIAL 06/2026 10/06/2026 335,42 0,22 6,70 0,00 342,34
TAXA CONDOMINIAL 07/2026 10/07/2026 335,42 2,35 6,71 0,45 345,93
Total 'P-0202': 670,84 2,57 13,41 0,45 688,27
`;

test("extrai CONDOMINIO: sem acento no cabeçalho Gestão", () => {
  const nome = extrairCondominioNomeRelatorioGestao(TEXTO_SALVADOR_LIFE);
  assert.equal(nome, "Residencial Salvador Life III");
});

test("interpretar gestão preenche condominioNome e linhas para layout Salvador Life", () => {
  const relatorio = interpretarTextoRelatorioInadimplenciaGestao(TEXTO_SALVADOR_LIFE);
  assert.equal(relatorio.condominioNome, "Residencial Salvador Life III");
  assert.ok(relatorio.linhas.length >= 2);
  assert.equal(
    relatorio.inconsistencias.some((item) => item.codigo === "estrutural.condominio_ausente"),
    false,
  );
  assert.equal(relatorio.linhas[0]?.unidade, "P-0202");
});

test("rótulo CONDOMINIO: em linha separada do nome", () => {
  const texto = "UNIDADES INADIMPLENTES\nGestão Condominial\nCONDOMINIO:\nResidencial Teste II\nP-0101\n";
  assert.equal(extrairCondominioNomeRelatorioGestao(texto), "Residencial Teste II");
});

const TEXTO_SALVADOR_LIFE_LAYOUT_PDF = `
Logo Gestão Condominial
UNIDADES INADIMPLENTES 22/12/2026 Pág: 1/1
Residencial Salvador Life III
Inadimplência até 22/12/2026 para contas emitidas e sub judice²
 F-0104
  Marcio Da Paixao
  TAXA CONDOMINIAL 09/2026 10/09/2026 335,42 11,79 6,87 7,93 362,01
Total 'F-0104': 335,42 11,79 6,87 7,93 362,01
Condomínio21 Corporate (SQL Server) - Group Software - 45.94/2.6.87.54
`;

test("ignora rodapé Condomínio21 e lê nome na linha antes de Inadimplência", () => {
  assert.equal(extrairCondominioNomeRelatorioGestao(TEXTO_SALVADOR_LIFE_LAYOUT_PDF), "Residencial Salvador Life III");
  const relatorio = interpretarTextoRelatorioInadimplenciaGestao(TEXTO_SALVADOR_LIFE_LAYOUT_PDF);
  assert.equal(relatorio.condominioNome, "Residencial Salvador Life III");
  assert.equal(relatorio.linhas[0]?.unidade, "F-0104");
  assert.equal(relatorio.linhas[0]?.condominioNome, "Residencial Salvador Life III");
  assert.equal(relatorio.matriz[1]?.[0], "Residencial Salvador Life III");
  assert.equal(extrairDataBaseRelatorioInadimplencia(TEXTO_SALVADOR_LIFE_LAYOUT_PDF), "2026-12-22");
});

test("fixture PDF Salvador Life F-0104 (Gestão Condominial / Condomínio21)", () => {
  const fixture = path.join(process.cwd(), "src/test/fixtures/relatorio-inadimplencia-salvador-life-f104.pdf");
  const texto = execFileSync("pdftotext", ["-layout", fixture, "-"], { encoding: "utf8" });
  const relatorio = interpretarTextoRelatorioInadimplenciaGestao(texto);
  assert.equal(relatorio.condominioNome, "Residencial Salvador Life III");
  assert.ok(relatorio.linhas.length >= 6);
  assert.equal(relatorio.linhas[0]?.unidade, "F-0104");
  for (const linha of relatorio.linhas) {
    assert.equal(linha.condominioNome, "Residencial Salvador Life III");
  }
  assert.ok(relatorio.dataBase);
  assert.ok(readFileSync(fixture).length > 1000);
});

test("fixture PDF Salvador Life F-0302 — acordo com parcelas na tabela inferior (08/15–15/15)", () => {
  const fixture = path.join(
    process.cwd(),
    "src/test/fixtures/relatorio-inadimplencia-salvador-life-f302-acordos.pdf",
  );
  const texto = execFileSync("pdftotext", ["-layout", fixture, "-"], { encoding: "utf8" });
  const relatorio = interpretarTextoRelatorioInadimplenciaGestao(texto);
  assert.equal(relatorio.linhas.length, 15);
  assert.equal(relatorio.linhas[0]?.categoria, "ACORDOS (01/15)");
  assert.equal(relatorio.linhas[7]?.categoria, "ACORDOS (08/15)");
  assert.equal(relatorio.linhas[14]?.categoria, "ACORDOS (15/15)");
  assert.equal(relatorio.linhas[14]?.valorOriginal, "226.35");
  assert.equal(
    relatorio.inconsistencias.some((item) => item.codigo === "financeira.subtotal_unidade_divergente"),
    false,
  );
});