import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { interpretarMatrizContatosUnidades } from "@/lib/importacoes/contatos-unidades/importar-matriz";
import { interpretarPdfContatosUnidades } from "@/lib/importacoes/contatos-unidades/interpretar-relatorio-contatos";

const fixturePdf = path.join(
  process.cwd(),
  "src/test/fixtures/relatorio-contatos-unidades-floratta.pdf",
);

const CONDOMINIO_CADASTRO = "Condomínio Residencial Floratta";
const CONDOMINIO_ID = 17;

async function matrizFloratta() {
  const buffer = readFileSync(fixturePdf);
  const pdf = await interpretarPdfContatosUnidades(buffer);
  assert.ok(pdf);
  assert.match(pdf.condominioNome, /floratta/i);
  return pdf.matriz;
}

test("contatos — condomínio Floratta por nome parcial", async () => {
  const matriz = await matrizFloratta();
  const condominios = [{ id: CONDOMINIO_ID, nome: CONDOMINIO_CADASTRO }];
  const unidades = [{ id: 1001, condominioId: CONDOMINIO_ID, identificacao: "01", bloco: "001" }];
  const { importaveis, linhas } = interpretarMatrizContatosUnidades(matriz, condominios, unidades);
  const pedro = importaveis.find((p) => /pedro lucas/i.test(p.responsavel.nome));
  assert.ok(pedro, `importáveis=${importaveis.length}`);
  assert.equal(pedro.unidadeId, 1001);
  assert.match(pedro.tipoRelatorio ?? "", /propriet/i);
  assert.equal(pedro.tipoVinculo, "Proprietario");
  assert.equal(pedro.responsavel.telefone, "75981086270");
  assert.equal("whatsapp" in pedro.responsavel, false);
  const porUnidade = importaveis.filter((p) => p.unidadeId === 1001);
  assert.ok(porUnidade.length >= 2, "vários contatos por unidade");
  assert.equal(linhas.some((l) => l.erro?.includes("Condomínio")), false);
});

test("contatos — unidade 001 01 com bloco e apartamento no cadastro", async () => {
  const matriz = await matrizFloratta();
  const condominios = [{ id: CONDOMINIO_ID, nome: CONDOMINIO_CADASTRO }];
  const unidades = [
    { id: 1001, condominioId: CONDOMINIO_ID, identificacao: "01", bloco: "001" },
    { id: 1002, condominioId: CONDOMINIO_ID, identificacao: "01", bloco: "002" },
  ];
  const { importaveis } = interpretarMatrizContatosUnidades(matriz, condominios, unidades);
  const pedro = importaveis.find((p) => /pedro lucas/i.test(p.responsavel.nome));
  const luara = importaveis.find((p) => /luara/i.test(p.responsavel.nome));
  assert.equal(pedro?.unidadeId, 1001);
  assert.equal(luara?.unidadeId, 1002);
});

test("contatos — unidade 001 01 com identificação 001-01 no cadastro", async () => {
  const matriz = await matrizFloratta();
  const condominios = [{ id: CONDOMINIO_ID, nome: CONDOMINIO_CADASTRO }];
  const unidades = [{ id: 2001, condominioId: CONDOMINIO_ID, identificacao: "001-01", bloco: "" }];
  const { importaveis } = interpretarMatrizContatosUnidades(matriz, condominios, unidades);
  const pedro = importaveis.find((p) => /pedro lucas/i.test(p.responsavel.nome));
  assert.equal(pedro?.unidadeId, 2001);
});

test("contatos — unidade 001 01 com identificação 001 01 no cadastro", async () => {
  const matriz = await matrizFloratta();
  const condominios = [{ id: CONDOMINIO_ID, nome: CONDOMINIO_CADASTRO }];
  const unidades = [{ id: 3001, condominioId: CONDOMINIO_ID, identificacao: "001 01", bloco: "" }];
  const { importaveis } = interpretarMatrizContatosUnidades(matriz, condominios, unidades);
  const pedro = importaveis.find((p) => /pedro lucas/i.test(p.responsavel.nome));
  assert.equal(pedro?.unidadeId, 3001);
});

test("contatos — erro quando unidade não existe no condomínio", async () => {
  const matriz = await matrizFloratta();
  const condominios = [{ id: CONDOMINIO_ID, nome: CONDOMINIO_CADASTRO }];
  const unidades = [{ id: 999, condominioId: CONDOMINIO_ID, identificacao: "99", bloco: "999" }];
  const { linhas } = interpretarMatrizContatosUnidades(matriz, condominios, unidades);
  assert.ok(linhas.some((l) => l.erro?.includes("Unidade não encontrada")));
});