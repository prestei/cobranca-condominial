import assert from "node:assert/strict";
import { test } from "node:test";
import {
  extrairCondominioNomeRelatorioGestao,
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